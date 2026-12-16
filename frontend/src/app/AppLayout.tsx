import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../features/auth/useAuth'
import BrandMark from '../ui/BrandMark'
import Icon, { type IconName } from '../ui/Icon'

type NavItem = { to: string; label: string; icon: IconName }

const SCHEDULE: NavItem = { to: '/schedule', label: 'לו״ז', icon: 'calendar' }

const NAV: Record<string, NavItem[]> = {
  teacher: [{ to: '/today', label: 'היום', icon: 'today' }, { to: '/students', label: 'תלמידים', icon: 'students' }, SCHEDULE],
  student: [{ to: '/practice', label: 'תרגול', icon: 'practice' }, { to: '/progress', label: 'התקדמות', icon: 'progress' }, SCHEDULE],
  parent: [{ to: '/children', label: 'הילדים', icon: 'children' }, SCHEDULE],
}

export default function AppLayout() {
  const { user } = useAuth()
  if (!user) return null
  const items: NavItem[] = [...NAV[user.role], { to: '/account', label: 'החשבון', icon: 'account' }]
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><BrandMark /><span className="brand-name">מאמן פסנתר</span></div>
        <nav className="main-nav" aria-label="ניווט ראשי">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to}>
              <Icon name={i.icon} />
              <span>{i.label}</span>
            </NavLink>
          ))}
        </nav>
      </header>
      <main><Outlet /></main>
    </div>
  )
}
