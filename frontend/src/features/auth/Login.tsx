import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from './useAuth'
import AuthLayout from './AuthLayout'
import { DEMO } from '../../api/client'

import studentIcon from '../../assets/pipo-ui/role-student.svg'
import parentIcon from '../../assets/pipo-ui/role-parent.svg'
import bookIcon from '../../assets/pipo-ui/role-teacher-book.svg'
import noteIcon from '../../assets/pipo-ui/role-teacher-note.svg'
import chevron from '../../assets/pipo-ui/entry-chevron.svg'

/** "Pipo / Entry role": the demo's invented accounts (src/demo/snapshot.json), one tap each, no password. */
const DEMO_ROLES = [
  { email: 'noa@example.com', tone: 'student', title: 'תלמידים', line: 'תרגול בבית והקלטת נגינה' },
  { email: 'parent@example.com', tone: 'parent', title: 'הורים', line: 'משימות ומעקב אחר ההתקדמות' },
  { email: 'teacher@example.com', tone: 'teacher', title: 'מורים', line: 'הכנת משימות ומשוב לתלמידים' },
] as const

function RoleIcon({ tone }: { tone: (typeof DEMO_ROLES)[number]['tone'] }) {
  if (tone === 'student') return <img src={studentIcon} width={31} height={32} alt="" />
  if (tone === 'parent') return <img src={parentIcon} width={31} height={25} alt="" />
  return (
    <span className="entry-book">
      <img src={bookIcon} width={27} height={21} alt="" />
      <img className="entry-book-note" src={noteIcon} width={6} height={11} alt="" />
    </span>
  )
}

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    await enter(email, password)
  }

  async function enter(address: string, secret: string) {
    setBusy(true)
    setError(null)
    try {
      await login(address, secret)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  if (DEMO) {
    return (
      <AuthLayout title="ברוכים הבאים לפיפו!" subtitle="בחרו תפקיד כדי להתחיל" footnote="כל השמות והנתונים בהדגמה בדויים">
        <div className="entry-roles">
          {DEMO_ROLES.map((r) => (
            <button key={r.email} type="button" className={`entry-role is-${r.tone}`} disabled={busy} onClick={() => enter(r.email, '')}>
              <span className="entry-role-icon" aria-hidden="true"><RoleIcon tone={r.tone} /></span>
              <span className="entry-role-text"><strong>{r.title}</strong><small>{r.line}</small></span>
              <span className="entry-role-go" aria-hidden="true"><img src={chevron} width={20} height={20} alt="" /></span>
            </button>
          ))}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="ברוכים הבאים לפיפו!" subtitle="התחברו כדי להמשיך לתרגל">
      <form onSubmit={submit} className="auth-form">
        <label className="field">
          <span>אימייל</span>
          <input type="email" autoComplete="email" inputMode="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>סיסמה</span>
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? 'מתחברים…' : 'כניסה'}</button>
      </form>
      <p className="auth-switch">עוד אין לכם חשבון? <Link to="/register">הרשמה</Link></p>
    </AuthLayout>
  )
}
