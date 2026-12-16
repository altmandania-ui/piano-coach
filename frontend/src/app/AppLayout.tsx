import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { messagesApi } from '../api/messages'
import { useAuth } from '../features/auth/useAuth'
import Icon, { type IconName } from '../ui/Icon'
import pianoTuts from '../assets/figma/piano-tuts.svg'
import people from '../assets/figma/people-v2.svg'
import pipoIcon from '../assets/figma/pipo-icon.svg'

/** A side slot of the tab bar: a Figma image icon, or one of the app's line icons. */
type NavItem = { to: string; label: string; img?: string; icon?: IconName }

/** The Figma tab bar: one item on each side and Pipo in the middle, who always takes you home. */
const BAR: Record<string, { home: NavItem; start: NavItem; end: NavItem }> = {
  student: {
    home: { to: '/practice', label: 'בית' },
    start: { to: '/schedule', label: 'השיעורים שלי', img: people },
    end: { to: '/progress', label: 'ההקלטות שלי', img: pianoTuts },
  },
  teacher: {
    home: { to: '/today', label: 'היום' },
    start: { to: '/students', label: 'תלמידים', img: people },
    end: { to: '/schedule', label: 'לו״ז', icon: 'calendar' },
  },
  parent: {
    home: { to: '/children', label: 'הילדים' },
    start: { to: '/account', label: 'החשבון', icon: 'account' },
    end: { to: '/schedule', label: 'לו״ז', icon: 'calendar' },
  },
}

/** Unread messages for the corner badge: checked on every page change and every 30 seconds. */
function useUnread(enabled: boolean): number {
  const [count, setCount] = useState(0)
  const { pathname } = useLocation()
  useEffect(() => {
    if (!enabled) return
    const check = () => messagesApi.unread().then((r) => setCount(r.count)).catch(() => undefined)
    check()
    const timer = setInterval(check, 30_000)
    return () => clearInterval(timer)
  }, [enabled, pathname])
  return count
}

function Side({ item }: { item: NavItem }) {
  return (
    <NavLink to={item.to} className="nav-side" aria-label={item.label}>
      {item.img ? <img className="nav-img" src={item.img} alt="" /> : item.icon && <Icon name={item.icon} />}
    </NavLink>
  )
}

export default function AppLayout() {
  const { user } = useAuth()
  const unread = useUnread(Boolean(user))
  const { pathname } = useLocation()
  if (!user) return null
  const bar = BAR[user.role]
  // The Figma flows (recording, reports, a new task) are full screens with their own way back: no tab bar there.
  const focused = /^\/(practice\/record|report\/|students\/\d+\/tasks\/new)/.test(pathname)
  if (focused) return <div className="app is-focused"><main><Outlet /></main></div>
  return (
    <div className="app">
      {/* The tab bar holds three things; the rest sit as small round buttons in the top corner. */}
      <div className="corner-actions">
        <NavLink to="/messages" className="account-corner" aria-label={unread ? `הודעות, ${unread} חדשות` : 'הודעות'}>
          <Icon name="chat" />
          {unread > 0 && <span className="badge corner-badge" aria-hidden="true">{unread}</span>}
        </NavLink>
        {user.role !== 'student' && (
          <NavLink to="/payments" className="account-corner" aria-label="תשלומים"><Icon name="wallet" /></NavLink>
        )}
        {user.role !== 'parent' && (
          <NavLink to="/account" className="account-corner" aria-label="החשבון"><Icon name="account" /></NavLink>
        )}
      </div>
      <main><Outlet /></main>
      <nav className="main-nav" aria-label="ניווט ראשי">
        <Side item={bar.start} />
        <NavLink to={bar.home.to} className="nav-home" aria-label={bar.home.label}>
          <img src={pipoIcon} width={91} height={91} alt="" draggable={false} />
        </NavLink>
        <Side item={bar.end} />
      </nav>
    </div>
  )
}
