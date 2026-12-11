import { useState } from 'react'
import { ArrowUpRight, ChevronDown, Layers3, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { itemPath, modules } from '../../constants/modules'

export default function Sidebar({ activeModule, collapsed, onToggle }) {
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose
  const { pathname } = useLocation()
  const [expanded, setExpanded] = useState({})

  return (
    <aside className="sidebar" aria-label="Application sidebar">
      <div className="brand">
        <Link to="/master" className="brand-link" aria-label="First Computer home">
          <span className="brand-mark"><Layers3 size={22} aria-hidden="true" /></span>
          <span className="brand-name">First Computer<small>Inventory management</small></span>
        </Link>
      </div>
      <nav className="navigation" aria-label="Modules">
        <p className="nav-label">Workspace</p>
        {modules.map((module) => {
          const active = activeModule.id === module.id
          const open = expanded[module.id] ?? active
          const path = '/' + module.id
          const Icon = module.icon
          function toggle() {
            setExpanded((previous) => ({ ...previous, [module.id]: !open }))
          }
          return (
            <div key={module.id}>
              <div className={'nav-module-row' + (active ? ' selected' : '')}>
                <NavLink to={path} end className="nav-module" title={collapsed ? module.name : undefined} aria-label={module.name}
                  onClick={(event) => {
                    if (collapsed || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                    if (pathname === path) {
                      event.preventDefault()
                      toggle()
                    } else {
                      setExpanded((previous) => ({ ...previous, [module.id]: true }))
                      if (window.matchMedia('(max-width: 720px)').matches) onToggle()
                    }
                  }}>
                  <Icon size={19} aria-hidden="true" />
                  <span>{module.name}</span>
                </NavLink>
                {!collapsed && (
                  <button type="button" className="module-toggle" aria-label={(open ? 'Collapse ' : 'Expand ') + module.name}
                    aria-expanded={open} aria-controls={'nav-' + module.id} onClick={toggle}>
                    <ChevronDown size={15} className="nav-chevron" aria-hidden="true" />
                  </button>
                )}
              </div>
              {!collapsed && (
                <div className="nav-items" id={'nav-' + module.id} hidden={!open}>
                  {module.items.map((item) => (
                    <NavLink key={item.id} to={itemPath(module, item)} end onClick={() => {
                      if (window.matchMedia('(max-width: 720px)').matches) onToggle()
                    }}>
                      {item.name}<ArrowUpRight size={13} aria-hidden="true" />
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </nav>
      <div className="sidebar-footer">
        <button type="button" onClick={onToggle} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          <ToggleIcon size={18} aria-hidden="true" /><span>Collapse sidebar</span>
        </button>
      </div>
    </aside>
  )
}
