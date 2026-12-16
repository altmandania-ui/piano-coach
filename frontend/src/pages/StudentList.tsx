import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, type Student } from '../api'

export default function StudentList() {
  const [students, setStudents] = useState<Student[]>([])
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.listStudents().then(setStudents).catch((e) => setError(e.message))
  }, [])

  async function addStudent(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      const s = await api.createStudent(name.trim())
      setStudents((prev) => [...prev, s].sort((a, b) => a.name.localeCompare(b.name, 'he')))
      setName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="page narrow-page">
      <h2>התלמידים שלי</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {students.length === 0 && <p className="muted">עוד אין תלמידים. הוסיפו תלמיד/ה, או שתפו את הקישור להרשמה.</p>}
      <ul className="roster-list">
        {students.map((s) => (
          <li key={s.id}>
            <Link to={`/students/${s.id}`}>
              <span className="avatar" aria-hidden="true">{s.name.trim().charAt(0)}</span>
              <span className="roster-name">{s.name}</span>
              <span className="roster-code" dir="ltr">{s.family_code}</span>
            </Link>
          </li>
        ))}
      </ul>
      <form onSubmit={addStudent} className="inline-form">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="שם התלמיד/ה" aria-label="שם תלמיד/ה חדש/ה" />
        <button type="submit" className="btn">הוספה</button>
      </form>
      <p className="muted small">ליד כל שם מופיע קוד המשפחה. התלמיד/ה וההורים נרשמים איתו.</p>
    </div>
  )
}
