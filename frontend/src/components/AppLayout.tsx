import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../useAuth'
import BrandMark from './BrandMark'

const NAV = {
  teacher: [{ to: '/students', label: 'תלמידים' }, { to: '/schedule', label: 'לו״ז' }],
  student: [{ to: '/practice', label: 'תרגול' }, { to: '/progress', label: 'התקדמות' }, { to: '/schedule', label: 'לו״ז' }],
  parent: [{ to: '/children', label: 'הילדים' }, { to: '/schedule', label: 'לו״ז' }],
}

export default function AppLayout() {
  const { user } = useAuth()
  if (!user) return null
  const items = [...NAV[user.role], { to: '/account', label: 'החשבון' }]
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><BrandMark /><span className="brand-name">מאמן פסנתר</span></div>
        <nav className="main-nav" aria-label="ניווט ראשי">
          {items.map((i) => <NavLink key={i.to} to={i.to}>{i.label}</NavLink>)}
        </nav>
      </header>
      <main><Outlet /></main>
    </div>
  )
}
