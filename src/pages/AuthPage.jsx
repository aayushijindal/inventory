import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, Layers3 } from 'lucide-react'
import { NavLink, Navigate, useLocation } from 'react-router-dom'
import { useSession } from '../context/session'
import { apiMessage, signIn } from '../services/api'

export default function AuthPage({ mode }) {
  const { user, loading, demoAvailable, enterDemo } = useSession()
  const location = useLocation()
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const register = mode === 'register'

  if (loading) return <div className="session-loading" role="status">Loading workspace…</div>
  if (user) {
    const from = location.state?.from
    return <Navigate to={typeof from === 'string' && /^\/(master|entry|reports|utility|tools)(\/|$)/.test(from) ? from : '/master'} replace />
  }

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await signIn(mode, Object.fromEntries(new FormData(event.currentTarget)))
    } catch (error) {
      setError(apiMessage(error, 'Unable to connect to authentication. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-brand">
        <div className="brand-link">
          <span className="brand-mark"><Layers3 size={22} aria-hidden="true" /></span>
          <span className="brand-name">First Computer<small>Inventory management</small></span>
        </div>
        <p>Manage your accounts and inventory in one workspace.</p>
      </section>
      <section className="auth-main" aria-labelledby="auth-heading">
        <div className="auth-card">
          <nav className="auth-tabs" aria-label="Authentication">
            <NavLink to="/login" state={location.state}>Log in</NavLink>
            <NavLink to="/register" state={location.state}>Register</NavLink>
          </nav>
          <h1 id="auth-heading">{register ? 'Create your account' : 'Log in to First Computer'}</h1>
          <form className="auth-form" onSubmit={submit}>
            {register && <label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={100} required /></label>}
            <label>Email address<input name="email" type="email" maxLength={254} autoComplete="username" required /></label>
            <label htmlFor="auth-password">Password</label>
            <div className="password-field">
              <input id="auth-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} maxLength={128} aria-describedby={register ? 'password-help' : undefined} required />
              <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
            {register && <small id="password-help">Use at least 8 characters.</small>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="action-button primary" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}<ArrowRight size={17} aria-hidden="true" />
            </button>
            {demoAvailable && !register && (
              <button type="button" className="action-button" onClick={enterDemo}>Continue in demo</button>
            )}
          </form>
        </div>
      </section>
    </main>
  )
}
