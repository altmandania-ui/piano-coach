import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api, ROLE_LABEL } from '../../api/client'
import { useAuth } from '../auth/useAuth'
import { LocationForm } from '../studio/LocationCard'
import RemindersCard from '../reminders/RemindersCard'

export default function Account() {
  const { user, logout, setUser } = useAuth()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  if (!user) return null

  async function linkChild(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      setUser(await api.linkChild(code.trim()))
      setCode('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="page narrow-page">
      <h1>החשבון</h1>
      <section className="panel account">
        <p className="account-name">{user.name}</p>
        <p className="muted" dir="ltr">{user.email}</p>
        <p>{ROLE_LABEL[user.role]}</p>
        {user.role === 'student' && user.students[0] && (
          <p className="family-code">קוד המשפחה שלך: <strong dir="ltr">{user.students[0].family_code}</strong>. ההורים שלך נרשמים איתו.</p>
        )}
      </section>

      {user.role === 'parent' && (
        <section className="panel">
          <h3>הילדים שלי</h3>
          <ul className="plain-list">{user.students.map((s) => <li key={s.id}>{s.name}</li>)}</ul>
          <form onSubmit={linkChild} className="inline-form">
            <input dir="ltr" className="code-input" maxLength={6} placeholder="קוד משפחה" aria-label="קוד משפחה של ילד/ה נוסף/ת"
              value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button className="btn">הוספת ילד/ה</button>
          </form>
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      )}

      {user.role === 'teacher' && <LocationForm />}

      <RemindersCard />

      <button className="btn block" onClick={async () => { await logout(); navigate('/login') }}>יציאה מהחשבון</button>
    </div>
  )
}
