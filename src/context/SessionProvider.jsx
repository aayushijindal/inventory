import { useEffect, useState } from 'react'
import { refreshSession, renewActiveSession, signOut, subscribeToSession } from '../services/api'
import { SessionContext } from './session'

const demoAvailable = import.meta.env.DEV && !import.meta.env.VITE_API_BASE_URL
const demoKey = 'first-accounts:demo-session'
const demoUser = { id: 'local-demo', name: 'Demo User', email: '' }

function readDemo() {
  try {
    return demoAvailable && sessionStorage.getItem(demoKey) === 'active'
  } catch {
    return false
  }
}

export default function SessionProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [demo, setDemo] = useState(readDemo)

  useEffect(() => {
    if (demo) return
    let active = true
    const unsubscribe = subscribeToSession(setUser)
    refreshSession().catch(() => {}).finally(() => { if (active) setLoading(false) })
    function renew() {
      if (document.visibilityState === 'visible') renewActiveSession()?.catch(() => {})
    }
    const interval = window.setInterval(renew, 15_000)
    document.addEventListener('visibilitychange', renew)
    return () => {
      active = false
      unsubscribe()
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', renew)
    }
  }, [demo])

  function enterDemo() {
    if (!demoAvailable) return
    setDemo(true)
    try {
      sessionStorage.setItem(demoKey, 'active')
    } catch {
      // Demo access still works for the current page when tab storage is blocked.
    }
  }

  async function logout() {
    if (!demo) return signOut()
    setDemo(false)
    try {
      sessionStorage.removeItem(demoKey)
    } catch {
      // The in-memory demo session has already been cleared.
    }
  }

  return (
    <SessionContext.Provider value={{
      user: demo ? demoUser : user,
      loading: loading && !demoAvailable,
      demoAvailable,
      enterDemo,
      logout,
    }}>
      {children}
    </SessionContext.Provider>
  )
}
