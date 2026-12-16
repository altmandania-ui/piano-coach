import { useEffect, useState } from 'react'
import { api, type PracticeSession, type Student } from '../api'

export default function TeacherDashboard() {
  const [students, setStudents] = useState<Student[]>([])
  const [selected, setSelected] = useState<Student | null>(null)
  const [sessions, setSessions] = useState<PracticeSession[]>([])
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.listStudents().then(setStudents).catch((e) => setError(String(e)))
  }, [])

  useEffect(() => {
    if (selected) api.listSessions(selected.id).then(setSessions).catch((e) => setError(String(e)))
  }, [selected])

  async function addStudent(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const s = await api.createStudent(name.trim())
    setStudents((prev) => [...prev, s])
    setName('')
  }

  return (
    <div className="columns">
      <section>
        <h2>Students</h2>
        {error && <p className="error">{error}</p>}
        <ul className="list">
          {students.map((s) => (
            <li key={s.id}>
              <button className={selected?.id === s.id ? 'active' : ''} onClick={() => setSelected(s)}>
                {s.name}
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={addStudent} className="row">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New student name" />
          <button type="submit">Add</button>
        </form>
      </section>

      <section>
        <h2>{selected ? `Practice reports: ${selected.name}` : 'Choose a student'}</h2>
        {selected && sessions.length === 0 && <p className="muted">No recordings yet.</p>}
        {sessions.map((s) => (
          <article key={s.id} className="card">
            <header>
              {new Date(s.created_at).toLocaleString()} · <span className={`badge ${s.status}`}>{s.status}</span>
            </header>
            <p>{s.summary}</p>
          </article>
        ))}
      </section>
    </div>
  )
}
