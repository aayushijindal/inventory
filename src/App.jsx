import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowUpRight, LayoutGrid } from 'lucide-react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import Header from './components/layout/Header'
import Sidebar from './components/layout/Sidebar'
import { itemPath, modules } from './constants/modules'
import { recordSchema } from './constants/records'
import SessionProvider from './context/SessionProvider'
import { useSession } from './context/session'
import AuthPage from './pages/AuthPage'
import RecordsPage from './pages/RecordsPage'

function Workspace() {
  const { moduleId, itemId } = useParams()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 720px)').matches)
  const module = modules.find(({ id }) => id === moduleId)
  const item = module?.items.find(({ id }) => id === itemId)
  const schema = item && recordSchema(module, item)

  useEffect(() => {
    if (!module || itemId) return

    function openMenuItem(event) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return

      const destination = module.items.find(({ shortcut }) => shortcut === event.key.toUpperCase())
      if (destination) navigate(itemPath(module, destination))
    }

    window.addEventListener('keydown', openMenuItem)
    return () => window.removeEventListener('keydown', openMenuItem)
  }, [itemId, module, navigate])

  if (!module) return <Navigate replace to="/master" />
  if (itemId && !item) return <Navigate replace to={'/' + module.id} />

  const Icon = module.icon
  return (
    <div className={'app-shell' + (collapsed ? ' sidebar-collapsed' : '')}>
      <a className="skip-link" href="#workspace">Skip to content</a>
      {!collapsed && <button type="button" className="sidebar-scrim" aria-label="Close sidebar" onClick={() => setCollapsed(true)} />}
      <Sidebar activeModule={module} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      <div className="main-shell">
        <Header module={module} item={item} />
        <main id="workspace" className="workspace" tabIndex={-1}>
          <div className="page-heading">
            <span className="page-icon"><Icon size={25} aria-hidden="true" /></span>
            <div><h1>{item?.name ?? module.name}</h1><p>{item ? module.name : 'First Computer workspace'}</p></div>
          </div>
          {schema ? (
            <RecordsPage key={itemPath(module, item)} path={itemPath(module, item)} schema={schema} />
          ) : item ? (
            <section className="content-card pending-content" aria-label={item.name}>
              <p>Page content is pending.</p>
              <Link className="back-link" to={'/' + module.id}><ArrowLeft size={16} aria-hidden="true" /> Back to {module.name}</Link>
            </section>
          ) : (
            <section className="content-card" aria-labelledby="menu-heading">
              <div className="card-heading">
                <LayoutGrid size={17} aria-hidden="true" /><h2 id="menu-heading">Menu items</h2>
                <span>{module.items.length} items</span>
              </div>
              <ul className="item-grid">
                {module.items.map((item) => (
                  <li key={item.id}>
                    <Link to={itemPath(module, item)} className="menu-item" aria-keyshortcuts={item.shortcut}>
                      <span className="item-number" aria-hidden="true">{item.shortcut}</span>
                      <span>{item.name}</span>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}

function ProtectedWorkspace() {
  const { user, loading } = useSession()
  const { pathname } = useLocation()
  if (loading) return <div className="session-loading" role="status">Loading workspace…</div>
  return user ? <Workspace /> : <Navigate to="/login" state={{ from: pathname }} replace />
}

export default function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route path="/login" element={<AuthPage key="login" mode="login" />} />
        <Route path="/register" element={<AuthPage key="register" mode="register" />} />
        <Route path="/:moduleId/:itemId?" element={<ProtectedWorkspace />} />
        <Route path="*" element={<Navigate replace to="/master" />} />
      </Routes>
    </SessionProvider>
  )
}
