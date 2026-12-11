import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL?.trim()
const vercelProxy = import.meta.env.MODE === 'vercel'
export const djangoEnabled = Boolean(baseURL || vercelProxy)
const throughProxy = vercelProxy || (import.meta.env.DEV && import.meta.env.VITE_API_DEV_PROXY === 'true')
const config = { baseURL: throughProxy ? '/api' : baseURL || '/api', withCredentials: true, timeout: 15000 }
const auth = axios.create(config)
export const api = axios.create(config)

let token
let expiresAt
let refreshing
const listeners = new Set()
const sessionEvents = typeof BroadcastChannel === 'function' ? new BroadcastChannel('first-accounts-session') : null

sessionEvents?.addEventListener('message', ({ data }) => {
  if (data === 'logout') publish(null)
})

function withSessionLock(task) {
  return navigator.locks ? navigator.locks.request('first-accounts-refresh', task) : task()
}

async function authPost(path, data, headers = {}) {
  if (djangoEnabled) {
    const response = await auth.get('/auth/csrf')
    headers = { ...headers, 'X-CSRFToken': response.data.csrfToken }
  }
  return auth.post(path, data, { headers })
}

function publish(session) {
  token = session?.accessToken
  expiresAt = session?.expiresAt
  listeners.forEach((listener) => listener(session?.user ?? null))
  return session
}

export function subscribeToSession(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function refreshSession() {
  if (!refreshing) {
    const request = withSessionLock(() => authPost('/auth/refresh'))
    refreshing = request
      .then(({ data }) => publish(data))
      .catch((error) => {
        if (djangoEnabled || error.response?.status === 401) publish(null)
        throw error
      })
      .finally(() => { refreshing = undefined })
  }
  return refreshing
}

export function renewActiveSession() {
  if (token && expiresAt && expiresAt - Date.now() <= 30_000) {
    return refreshSession()
  }
}

export async function restoreSession() {
  const session = await refreshSession()
  if (!djangoEnabled) return session
  const { data } = await auth.get('/auth/me', { headers: { Authorization: 'Bearer ' + session.accessToken } })
  if (token === session.accessToken) return publish({ ...session, user: data.user })
  return session
}

export async function signIn(mode, fields) {
  const { data } = await withSessionLock(() => authPost('/auth/' + mode, fields))
  return publish(data)
}

export async function signOut() {
  await refreshing?.catch(() => {})
  await withSessionLock(() => authPost('/auth/logout', undefined, token ? { Authorization: 'Bearer ' + token } : {}))
  publish(null)
  sessionEvents?.postMessage('logout')
}

api.interceptors.request.use((request) => {
  if (token) request.headers.set('Authorization', 'Bearer ' + token)
  return request
})

api.interceptors.response.use(undefined, async (error) => {
  const request = error.config
  if (error.response?.status !== 401 || !request || request.sessionRetried || request.signal?.aborted) throw error
  request.sessionRetried = true
  if (!token || request.headers.get('Authorization') === 'Bearer ' + token) await refreshSession()
  return api(request)
})

export function apiMessage(error, fallback) {
  return error.response?.data?.message || fallback
}
