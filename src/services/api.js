import axios from 'axios'

const config = { baseURL: import.meta.env.VITE_API_BASE_URL || '/api', withCredentials: true }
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
    const request = withSessionLock(() => auth.post('/auth/refresh'))
    refreshing = request
      .then(({ data }) => publish(data))
      .catch((error) => {
        if (error.response?.status === 401) publish(null)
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

export async function signIn(mode, fields) {
  const { data } = await withSessionLock(() => auth.post('/auth/' + mode, fields))
  return publish(data)
}

export async function signOut() {
  await refreshing?.catch(() => {})
  await withSessionLock(() => auth.post('/auth/logout', undefined, { headers: token ? { Authorization: 'Bearer ' + token } : {} }))
  publish(null)
  sessionEvents?.postMessage('logout')
}

api.interceptors.request.use((request) => {
  if (token) request.headers.set('Authorization', 'Bearer ' + token)
  return request
})

api.interceptors.response.use(undefined, async (error) => {
  const request = error.config
  if (error.response?.status !== 401 || !request || request.sessionRetried) throw error
  request.sessionRetried = true
  if (!token || request.headers.get('Authorization') === 'Bearer ' + token) await refreshSession()
  return api(request)
})

export function apiMessage(error, fallback) {
  return error.response?.data?.message || fallback
}
