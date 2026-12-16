import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../useAuth'
import AuthLayout from '../components/AuthLayout'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(email, password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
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
