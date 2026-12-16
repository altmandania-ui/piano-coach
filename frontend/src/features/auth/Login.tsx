import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from './useAuth'
import AuthLayout from './AuthLayout'
import { DEMO } from '../../api/client'

/** The demo's invented accounts (src/demo/snapshot.json): one tap, no password. */
const DEMO_ACCOUNTS = [
  { email: 'teacher@example.com', label: 'כניסה כמורה' },
  { email: 'parent@example.com', label: 'כניסה כהורה' },
  { email: 'noa@example.com', label: 'כניסה כתלמידה' },
]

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
      <AuthLayout title="גרסת הדגמה" subtitle="כל השמות והנתונים כאן מומצאים. בחרו איך להיכנס:">
        <div className="auth-form">
          {DEMO_ACCOUNTS.map((a) => (
            <button key={a.email} type="button" className="btn primary block" disabled={busy} onClick={() => enter(a.email, '')}>{a.label}</button>
          ))}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="כניסה" subtitle="ברוכים השבים. התחברו כדי להמשיך לתרגל.">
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
