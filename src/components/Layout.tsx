import { NavLink, Link, Outlet } from 'react-router-dom'
import { Home, ScanLine, Network, LayoutDashboard, Settings, LogOut } from 'lucide-react'
import { useApp } from '../state'

// Replace this text with the official logo file when marketing supplies it.
function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2" aria-label="MCC Premium Label Solutions, go to Home">
      <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-brand-teal font-heading text-sm font-bold text-white">MCC</span>
      <span className="font-heading text-sm font-semibold leading-tight text-white">
        MCC Premium
        <br />
        Label Solutions
      </span>
    </Link>
  )
}

export function Layout() {
  const { me, signOut } = useApp()
  const showDash = me && me.role !== 'employee'
  const items = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/scan', label: 'Scan', icon: ScanLine },
    { to: '/web', label: 'Web', icon: Network },
    ...(showDash ? [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] : []),
    { to: '/settings', label: 'Settings', icon: Settings },
  ]
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 bg-ink">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2">
          <Logo />
          <div className="flex items-center gap-3">
            <div className="hidden text-right text-xs text-white/80 sm:block">
              <div className="font-semibold text-white">{me?.name}</div>
              <div>{me?.job_title}</div>
            </div>
            <button
              onClick={signOut}
              className="flex min-h-11 items-center gap-1 rounded-[10px] border border-white/30 px-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              <LogOut size={16} /> Switch
            </button>
          </div>
        </div>
        <nav className="hidden border-t border-white/10 md:block">
          <div className="mx-auto flex max-w-6xl gap-1 px-4">
            {items.map((i) => (
              <NavLink
                key={i.to}
                to={i.to}
                end={i.end}
                className={({ isActive }) =>
                  `flex min-h-12 items-center gap-2 border-b-2 px-4 text-sm font-semibold ${isActive ? 'border-brand-blue text-white' : 'border-transparent text-white/70 hover:text-white'}`
                }
              >
                <i.icon size={18} /> {i.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>
      <Outlet />
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white md:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="flex">
          {items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              end={i.end}
              className={({ isActive }) =>
                `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${isActive ? 'text-brand-teal' : 'text-neutral-500'}`
              }
            >
              <i.icon size={22} />
              {i.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
