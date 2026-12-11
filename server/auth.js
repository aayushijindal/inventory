import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'

const deriveKey = promisify(scrypt)
const accessLifetime = 15 * 60_000
const refreshLifetime = 7 * 24 * 60 * 60_000
const cookieName = 'first_accounts_refresh'
const digest = (value) => createHash('sha256').update(value).digest('hex')
const makeToken = () => randomBytes(32).toString('base64url')
const publicUser = ({ id, name, email }) => ({ id, name, email })

function reply(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size <= 16_384) chunks.push(chunk)
  }
  if (size > 16_384) return null
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return null
  }
}

export function createAuthMiddleware({ directory, secureCookies = false }) {
  const usersFile = join(directory, 'users.json')
  const access = new Map()
  const refresh = new Map()
  const attempts = new Map()
  const dummySalt = makeToken()
  const dummyHash = randomBytes(64)
  let users

  function readUsers() {
    if (users) return users
    try {
      users = JSON.parse(readFileSync(usersFile, 'utf8'))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      users = []
    }
    return users
  }

  function saveUser(user) {
    const next = [...readUsers(), user]
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    const temporary = usersFile + '.tmp'
    writeFileSync(temporary, JSON.stringify(next), { mode: 0o600 })
    renameSync(temporary, usersFile)
    users = next
  }

  function setCookie(res, value, seconds) {
    const secure = secureCookies ? '; Secure' : ''
    res.setHeader('Set-Cookie', cookieName + '=' + value + '; Max-Age=' + seconds + '; Path=/api/auth; HttpOnly; SameSite=Strict' + secure)
  }

  function live(map, token) {
    if (!token) return undefined
    const key = digest(token)
    const entry = map.get(key)
    if (entry && entry.expires > Date.now()) return entry
    map.delete(key)
  }

  function revokeSession(sessionId) {
    for (const store of [access, refresh]) {
      for (const [key, entry] of store) {
        if (entry.sessionId === sessionId) store.delete(key)
      }
    }
  }

  function issue(res, user, sessionId = randomUUID(), expires = Date.now() + refreshLifetime) {
    const accessToken = makeToken()
    const refreshToken = makeToken()
    const expiresAt = Math.min(Date.now() + accessLifetime, expires)
    access.set(digest(accessToken), { user, sessionId, expires: expiresAt })
    refresh.set(digest(refreshToken), { user, sessionId, expires })
    setCookie(res, refreshToken, Math.ceil((expires - Date.now()) / 1000))
    return { user, accessToken, expiresAt }
  }

  let lastSweep = 0
  function sweep() {
    const now = Date.now()
    if (now - lastSweep < 60_000) return
    lastSweep = now
    for (const store of [access, refresh, attempts]) {
      for (const [key, entry] of store) {
        if (entry.expires <= now) store.delete(key)
      }
    }
  }

  async function authenticate(req, res, register, existingSession) {
    if (!req.headers['content-type']?.startsWith('application/json')) {
      return reply(res, 415, { message: 'Send credentials as JSON.' })
    }
    const key = req.socket.remoteAddress
    const previous = attempts.get(key)
    const now = Date.now()
    const attempt = previous?.expires > now ? previous : { count: 0, expires: now + 60_000 }
    attempts.set(key, attempt)
    if (++attempt.count > 12) return reply(res, 429, { message: 'Too many attempts. Try again in a minute.' })

    const body = await readBody(req)
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const name = typeof body?.name === 'string' ? body.name.trim() : ''
    const password = typeof body?.password === 'string' ? body.password : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !password || password.length > 128 ||
        register && (name.length < 2 || name.length > 100 || password.length < 8)) {
      return reply(res, 400, { message: register ? 'Enter your name, a valid email, and a password of 8–128 characters.' : 'Enter a valid email and password.' })
    }

    let user = readUsers().find((candidate) => candidate.email === email)
    if (register) {
      if (user) return reply(res, 409, { message: 'An account already uses this email.' })
      const salt = makeToken()
      const hash = await deriveKey(password, salt, 64)
      if (readUsers().some((candidate) => candidate.email === email)) {
        return reply(res, 409, { message: 'An account already uses this email.' })
      }
      user = { id: randomUUID(), name, email, salt, hash: hash.toString('hex') }
      saveUser(user)
    } else {
      const hash = await deriveKey(password, user?.salt ?? dummySalt, 64)
      const expected = user ? Buffer.from(user.hash, 'hex') : dummyHash
      if (!timingSafeEqual(hash, expected) || !user) {
        return reply(res, 401, { message: 'Email or password is incorrect.' })
      }
    }
    if (existingSession) revokeSession(existingSession.sessionId)
    return reply(res, register ? 201 : 200, issue(res, publicUser(user)))
  }

  return async (req, res, next) => {
    const path = req.url?.split('?')[0]
    if (!path?.startsWith('/api/auth/')) return next()
    try {
      sweep()
      const origin = req.headers.origin
      if (origin && origin !== 'http://' + req.headers.host && origin !== 'https://' + req.headers.host) {
        return reply(res, 403, { message: 'Origin is not allowed.' })
      }
      const cookie = req.headers.cookie?.split(';').map((part) => part.trim())
        .find((part) => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1)
      const refreshSession = live(refresh, cookie)
      const accessSession = live(access, req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1])
      switch (req.method + ' ' + path) {
        case 'POST /api/auth/register':
          return await authenticate(req, res, true, refreshSession)
        case 'POST /api/auth/login':
          return await authenticate(req, res, false, refreshSession)
        case 'GET /api/auth/me':
          return accessSession ? reply(res, 200, { user: accessSession.user }) : reply(res, 401, { message: 'Sign in to continue.' })
        case 'POST /api/auth/refresh':
          if (!refreshSession) return reply(res, 401, { message: 'Your session expired. Sign in again.' })
          refresh.delete(digest(cookie))
          return reply(res, 200, issue(res, refreshSession.user, refreshSession.sessionId, refreshSession.expires))
        case 'POST /api/auth/logout':
          if (refreshSession) revokeSession(refreshSession.sessionId)
          if (accessSession && accessSession.sessionId !== refreshSession?.sessionId) revokeSession(accessSession.sessionId)
          setCookie(res, '', 0)
          return reply(res, 200, { success: true })
        default:
          return reply(res, 404, { message: 'Unknown authentication endpoint.' })
      }
    } catch (error) {
      console.error('Authentication request failed', error)
      if (!res.headersSent) reply(res, 500, { message: 'Authentication is unavailable. Try again.' })
    }
  }
}
