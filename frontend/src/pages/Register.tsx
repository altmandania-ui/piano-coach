import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api, type Role } from '../api'
import { useAuth } from '../useAuth'
import AuthLayout from '../components/AuthLayout'

const ROLE_OPTIONS: { role: Role; title: string; hint: string }[] = [
  { role: 'student', title: 'אני תלמיד/ה', hint: 'מקליטים תרגול ורואים מה לתרגל' },
  { role: 'parent', title: 'אני הורה', hint: 'רואים שיעורים, התקדמות ותשלומים' },
  { role: 'teacher', title: 'אני המורה', hint: 'מנהלים את התלמידים והשיעורים' },
]

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [teacherExists, setTeacherExists] = useState(true)
  const [role, setRole] = useState<Role>('student')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.authStatus().then((s) => setTeacherExists(s.teacher_exists)).catch(() => undefined)
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await register({ name, email, password, role, family_code: code.trim() || undefined })
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const options = ROLE_OPTIONS.filter((o) => o.role !== 'teacher' || !teacherExists)

  return (
    <AuthLayout title="הרשמה" subtitle="כמה פרטים ואתם בפנים.">
      <form onSubmit={submit} className="auth-form">
        <fieldset className="role-picker">
          <legend>מי נרשם/ת?</legend>
          {options.map((o) => (
            <label key={o.role} className={`role-option ${role === o.role ? 'checked' : ''}`}>
              <input type="radio" name="role" value={o.role} checked={role === o.role} onChange={() => setRole(o.role)} />
              <strong>{o.title}</strong>
              <span>{o.hint}</span>
            </label>
          ))}
        </fieldset>

        <label className="field">
          <span>{role === 'parent' ? 'השם שלך (ההורה)' : 'שם מלא'}</span>
          <input autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>אימייל</span>
          <input type="email" autoComplete="email" inputMode="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>סיסמה</span>
          <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          <small className="muted">לפחות 8 תווים</small>
        </label>
        {role !== 'teacher' && (
          <label className="field">
            <span>קוד משפחה{role === 'student' ? ' (אם קיבלתם מהמורה)' : ''}</span>
            <input
              dir="ltr" autoCapitalize="characters" autoComplete="off" maxLength={6}
              required={role === 'parent'} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="code-input" placeholder="ABC234"
            />
            <small className="muted">
              {role === 'parent' ? 'הקוד של הילד/ה, מהמורה. אפשר להוסיף עוד ילדים אחר כך.' : 'בלי קוד תצטרפו כתלמיד/ה חדש/ה אצל המורה.'}
            </small>
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? 'נרשמים…' : 'יצירת חשבון'}</button>
      </form>
      <p className="auth-switch">כבר יש לכם חשבון? <Link to="/login">כניסה</Link></p>
    </AuthLayout>
  )
}
