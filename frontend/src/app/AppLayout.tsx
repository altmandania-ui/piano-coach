import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { messagesApi } from '../api/messages'
import { useAuth } from '../features/auth/useAuth'
import Pipo from '../ui/Pipo'
import Icon, { type IconName } from '../ui/Icon'
import pianoKeys from '../assets/figma/piano-keys.svg'
import people from '../assets/figma/people.svg'

/** Icons drawn in the Figma design are used as they are; the rest are the app's line icons. */
const FIGMA_ICON: Partial<Record<IconName, string>> = { practice: pianoKeys, students: people, children: people }

type NavItem = { to: string; label: string; icon: IconName }

const SCHEDULE: NavItem = { to: '/schedule', label: 'לו״ז', icon: 'calendar' }
const PAYMENTS: NavItem = { to: '/payments', label: 'תשלומים', icon: 'wallet' }
const MESSAGES: NavItem = { to: '/messages', label: 'הודעות', icon: 'chat' }

const NAV: Record<string, NavItem[]> = {
  teacher: [{ to: '/today', label: 'היום', icon: 'today' }, { to: '/students', label: 'תלמידים', icon: 'students' }, SCHEDULE, PAYMENTS, MESSAGES],
  student: [{ to: '/practice', label: 'תרגול', icon: 'practice' }, { to: '/progress', label: 'התקדמות', icon: 'progress' }, SCHEDULE, MESSAGES],
  parent: [{ to: '/children', label: 'הילדים', icon: 'children' }, SCHEDULE, PAYMENTS, MESSAGES],
}

/** Unread messages for the tab bar badge: checked on every page change and every 30 seconds. */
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

export default function AppLayout() {
  const { user } = useAuth()
  const unread = useUnread(Boolean(user))
  if (!user) return null
  const items: NavItem[] = [...NAV[user.role], { to: '/account', label: 'החשבון', icon: 'account' }]
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><Pipo size={44} /><span className="brand-name">פיפו</span></div>
        <nav className="main-nav" aria-label="ניווט ראשי">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to}>
              {FIGMA_ICON[i.icon] ? <img className="nav-img" src={FIGMA_ICON[i.icon]} alt="" /> : <Icon name={i.icon} />}
              <span>{i.label}</span>
              {i.to === '/messages' && unread > 0 && <span className="badge nav-badge" aria-label={`${unread} הודעות חדשות`}>{unread}</span>}
            </NavLink>
          ))}
        </nav>
      </header>
      <main><Outlet /></main>
    </div>
  )
}
