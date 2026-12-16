import { useCallback, useEffect, useState } from 'react'
import { api, parseAnalysis, type Assignment, type PracticeSession, type Student, type StudentReport } from '../api'
import AnalysisView from '../components/AnalysisView'

export default function TeacherDashboard() {
  const [students, setStudents] = useState<Student[]>([])
  const [selected, setSelected] = useState<Student | null>(null)
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [sessions, setSessions] = useState<PracticeSession[]>([])
  const [report, setReport] = useState<StudentReport | null>(null)
  const [name, setName] = useState('')
  const [pieceTitle, setPieceTitle] = useState('')
  const [pieceNotes, setPieceNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  useEffect(() => {
    api.listStudents().then(setStudents).catch(fail)
  }, [])

  const loadStudent = useCallback((s: Student) => {
    setError(null)
    Promise.all([api.listAssignments(s.id), api.listSessions(s.id), api.getReport(s.id)])
      .then(([a, ss, r]) => {
        setAssignments(a)
        setSessions(ss)
        setReport(r)
      })
      .catch(fail)
  }, [])

  function selectStudent(s: Student) {
    setSelected(s)
    loadStudent(s)
  }

  async function addStudent(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      const s = await api.createStudent(name.trim())
      setStudents((prev) => [...prev, s])
      setName('')
    } catch (err) {
      fail(err)
    }
  }

  async function addAssignment(e: React.FormEvent) {
    e.preventDefault()
    if (!selected || !pieceTitle.trim()) return
    try {
      await api.createAssignment(selected.id, pieceTitle.trim(), pieceNotes.trim())
      setPieceTitle('')
      setPieceNotes('')
      loadStudent(selected)
    } catch (err) {
      fail(err)
    }
  }

  async function attachScore(a: Assignment, file: File | undefined) {
    if (!file || !selected) return
    try {
      await api.uploadReference(a.id, file)
      loadStudent(selected)
    } catch (err) {
      fail(err)
    }
  }

  const pieceTitleOf = (id: number | null) => assignments.find((a) => a.id === id)?.piece_title ?? 'Free practice'

  return (
    <div className="columns">
      <section>
        <h2>Students</h2>
        <ul className="list">
          {students.map((s) => (
            <li key={s.id}>
              <button className={selected?.id === s.id ? 'active' : ''} onClick={() => selectStudent(s)}>
                {s.name}
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={addStudent} className="row">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New student name" aria-label="New student name" />
          <button type="submit">Add</button>
        </form>
      </section>

      <section>
        {error && <p className="error" role="alert">{error}</p>}
        {!selected ? (
          <h2>Choose a student</h2>
        ) : (
          <>
            <h2>{selected.name}</h2>

            {report && (
              <div className="card">
                <h3>Summary</h3>
                <p className="muted">
                  {report.total_recordings} recordings · {report.total_practice_minutes} minutes of practice
                </p>
                {report.pieces.map((p) => (
                  <div key={p.assignment_id ?? 'free'} className="piece-report">
                    <strong>{p.piece_title}</strong> · {p.recordings} recordings
                    {p.accuracy_trend.length > 0 && (
                      <div className="muted">Notes correct per take: {p.accuracy_trend.map((v) => `${Math.round(v)}%`).join(' → ')}</div>
                    )}
                    {p.recurring_problem_bars.length > 0 && (
                      <div>Keeps going wrong in bars: <strong>{p.recurring_problem_bars.join(', ')}</strong></div>
                    )}
                    {p.latest_suggestions.length > 0 && (
                      <ul>{p.latest_suggestions.map((t, i) => <li key={i}>{t}</li>)}</ul>
                    )}
                  </div>
                ))}
              </div>
            )}

            <h3>Assignments</h3>
            {assignments.length === 0 && <p className="muted">No assignments yet.</p>}
            {assignments.map((a) => (
              <div key={a.id} className="card assignment">
                <div>
                  <strong>{a.piece_title}</strong>
                  {a.notes && <div className="muted">{a.notes}</div>}
                </div>
                <label className="file">
                  {a.reference_midi_path ? '✓ Score attached (replace)' : 'Attach score (MIDI)'}
                  <input type="file" accept=".mid,.midi,audio/midi" onChange={(e) => attachScore(a, e.target.files?.[0])} />
                </label>
              </div>
            ))}
            <form onSubmit={addAssignment} className="row">
              <input value={pieceTitle} onChange={(e) => setPieceTitle(e.target.value)} placeholder="Piece" aria-label="Piece" />
              <input value={pieceNotes} onChange={(e) => setPieceNotes(e.target.value)} placeholder="Instructions (optional)" aria-label="Instructions" />
              <button type="submit">Add assignment</button>
            </form>

            <h3>Recordings</h3>
            {sessions.length === 0 && <p className="muted">No recordings yet.</p>}
            {sessions.map((s) => {
              const analysis = parseAnalysis(s)
              return (
                <article key={s.id} className="card">
                  <header>
                    {new Date(s.created_at).toLocaleString()} · {pieceTitleOf(s.assignment_id)} ·{' '}
                    <span className={`badge ${s.status}`}>{s.status}</span>
                  </header>
                  {analysis ? <AnalysisView analysis={analysis} /> : <p>{s.summary}</p>}
                </article>
              )
            })}
          </>
        )}
      </section>
    </div>
  )
}
