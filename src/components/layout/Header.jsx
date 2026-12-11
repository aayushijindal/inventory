import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, ChevronRight, LogOut, Search } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { itemPath, modules } from '../../constants/modules'
import { useSession } from '../../context/session'
import { apiMessage } from '../../services/api'

const destinations = modules.flatMap((module) => module.items.map((item) => ({ module, item })))

export default function Header({ module, item }) {
  const [query, setQuery] = useState('')
  const [panel, setPanel] = useState(null)
  const [signOutError, setSignOutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const { user, logout: endSession } = useSession()
  const searchInput = useRef(null)
  const header = useRef(null)
  const location = useLocation()
  const normalizedQuery = query.trim().toLowerCase()
  const initials = user.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()
  const results = destinations.filter(({ module, item }) =>
    (module.name + ' ' + item.name).toLowerCase().includes(normalizedQuery),
  )

  async function logout() {
    setSignOutError('')
    setSigningOut(true)
    try {
      await endSession()
    } catch (error) {
      setSignOutError(apiMessage(error, 'Could not log out. Try again.'))
    } finally {
      setSigningOut(false)
    }
  }

  useEffect(() => {
    function handleKey(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInput.current?.focus()
        setPanel('search')
      }
      if (event.key === 'Escape') setPanel(null)
    }
    function handleOutside(event) {
      if (!header.current?.contains(event.target)) setPanel(null)
    }
    window.addEventListener('keydown', handleKey)
    window.addEventListener('pointerdown', handleOutside)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('pointerdown', handleOutside)
    }
  }, [])

  useEffect(() => {
    setPanel(null)
    setQuery('')
  }, [location.pathname])

  return (
    <header className="topbar" ref={header}>
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <span>Workspace</span><ChevronRight size={14} aria-hidden="true" />
        {item ? <Link to={'/' + module.id}>{module.name}</Link> : <strong aria-current="page">{module.name}</strong>}
        {item && <><ChevronRight size={14} aria-hidden="true" /><strong aria-current="page">{item.name}</strong></>}
      </nav>
      <div className="header-actions">
        <div className="search">
          <Search size={17} aria-hidden="true" />
          <input ref={searchInput} aria-label="Search menu items" placeholder="Search menu items…" value={query} onFocus={() => setPanel('search')} onChange={(event) => { setQuery(event.target.value); setPanel('search') }} />
          <kbd>Ctrl K</kbd>
          {panel === 'search' && (
            <div className="header-panel search-results">
              {results.length ? results.map(({ module, item }) => (
                <Link key={itemPath(module, item)} to={itemPath(module, item)} onClick={() => { setPanel(null); setQuery('') }}>
                  {item.name}<small>{module.name}</small>
                </Link>
              )) : <p>No matching menu items.</p>}
            </div>
          )}
        </div>
        <div className="header-control">
          <button type="button" className="icon-button" aria-label="Notifications" aria-expanded={panel === 'notifications'} onClick={() => setPanel(panel === 'notifications' ? null : 'notifications')}><Bell size={19} aria-hidden="true" /></button>
          {panel === 'notifications' && <div className="header-panel info-panel"><strong>Notifications</strong><p>No new notifications.</p></div>}
        </div>
        <div className="header-control profile">
          <button type="button" className="profile-button" aria-label="Workspace profile" aria-expanded={panel === 'profile'} onClick={() => setPanel(panel === 'profile' ? null : 'profile')}>
            <span className="avatar" aria-hidden="true">{initials}</span><ChevronDown size={14} aria-hidden="true" />
          </button>
          {panel === 'profile' && <div className="header-panel info-panel profile-panel">
            <strong>{user.name}</strong><p>{user.email}</p>
            <button type="button" className="profile-logout" onClick={logout} disabled={signingOut}><LogOut size={16} aria-hidden="true" />{signingOut ? 'Logging out…' : 'Log out'}</button>
            {signOutError && <p className="form-error" role="alert">{signOutError}</p>}
          </div>}
        </div>
      </div>
    </header>
  )
}
