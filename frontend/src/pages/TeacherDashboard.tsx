import { useCallback, useEffect, useState } from 'react'
import { api, parseAnalysis, type Assignment, type PracticeSession, type Student, type StudentReport } from '../api'
import AnalysisView from '../components/AnalysisView'

const STATUS_LABEL: Record<PracticeSession['status'], string> = { analyzed: 'נותח', failed: 'הניתוח נכשל', pending: 'בניתוח' }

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
    setReport(null)
    loadStudent(s)
    window.scrollTo({ top: 0 })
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

  const pieceTitleOf = (id: number | null) => assignments.find((a) => a.id === id)?.piece_title ?? 'תרגול חופשי'

  return (
    <div className={`teacher ${selected ? 'has-selection' : ''}`}>
      <aside className="roster">
        <h2>התלמידים שלי</h2>
        {students.length === 0 && <p className="muted">עוד אין תלמידים. הוסיפו את התלמיד/ה הראשון/ה.</p>}
        <ul className="roster-list">
          {students.map((s) => (
            <li key={s.id}>
              <button aria-current={selected?.id === s.id} onClick={() => selectStudent(s)}>
                <span className="avatar" aria-hidden="true">{s.name.trim().charAt(0)}</span>
                {s.name}
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={addStudent} className="inline-form">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="שם התלמיד/ה" aria-label="שם תלמיד/ה חדש/ה" />
          <button type="submit" className="btn">הוספה</button>
        </form>
      </aside>

      <section className="detail">
        {error && <p className="error" role="alert">{error}</p>}
        {!selected ? (
          <div className="empty-state">
            <h2>בחרו תלמיד/ה</h2>
            <p className="muted">כאן יופיעו התרגילים, ההקלטות והסיכום של כל תלמיד/ה.</p>
          </div>
        ) : (
          <>
            <button className="back" onClick={() => setSelected(null)}>חזרה לרשימה</button>
            <h2 className="student-name">{selected.name}</h2>

            {report && report.total_recordings > 0 && (
              <section className="panel summary">
                <h3>סיכום למורה</h3>
                <p className="muted">
                  {report.total_recordings} הקלטות, {report.total_practice_minutes} דקות נגינה
                </p>
                {report.pieces.map((p) => (
                  <div key={p.assignment_id ?? 'free'} className="piece-report">
                    <h4>{p.piece_title}</h4>
                    {p.accuracy_trend.length > 0 && (
                      <div className="trend" aria-label={`תווים נכונים לפי הקלטה: ${p.accuracy_trend.map((v) => `${Math.round(v)}%`).join(', ')}`}>
                        {p.accuracy_trend.map((v, i) => (
                          <span key={i} className="trend-bar" style={{ blockSize: `${Math.max(8, v)}%` }} title={`${Math.round(v)}%`} />
                        ))}
                        <span className="trend-label">{Math.round(p.accuracy_trend.at(-1)!)}% בהקלטה האחרונה</span>
                      </div>
                    )}
                    {p.recurring_problem_bars.length > 0 && (
                      <p className="recurring">חוזר על עצמו בתיבות {p.recurring_problem_bars.join(', ')}</p>
                    )}
                    {p.latest_suggestions.length > 0 && (
                      <ul className="tips-list">{p.latest_suggestions.map((t, i) => <li key={i}>{t}</li>)}</ul>
                    )}
                  </div>
                ))}
              </section>
            )}

            <section className="panel">
              <h3>תרגילים</h3>
              {assignments.length === 0 && <p className="muted">עוד אין תרגילים. הוסיפו יצירה וצרפו את התווים שלה כקובץ MIDI.</p>}
              <ul className="assignments">
                {assignments.map((a) => (
                  <li key={a.id}>
                    <div>
                      <strong>{a.piece_title}</strong>
                      {a.notes && <p className="muted">{a.notes}</p>}
                    </div>
                    <label className={`file ${a.reference_midi_path ? 'attached' : ''}`}>
                      {a.reference_midi_path ? 'התווים צורפו (החלפה)' : 'צירוף תווים (MIDI)'}
                      <input type="file" accept=".mid,.midi,audio/midi" onChange={(e) => attachScore(a, e.target.files?.[0])} />
                    </label>
                  </li>
                ))}
              </ul>
              <form onSubmit={addAssignment} className="stack-form">
                <input value={pieceTitle} onChange={(e) => setPieceTitle(e.target.value)} placeholder="שם היצירה" aria-label="שם היצירה" />
                <input value={pieceNotes} onChange={(e) => setPieceNotes(e.target.value)} placeholder="הנחיות לתלמיד/ה (לא חובה)" aria-label="הנחיות" />
                <button type="submit" className="btn">הוספת תרגיל</button>
              </form>
            </section>

            <section className="panel">
              <h3>הקלטות</h3>
              {sessions.length === 0 && <p className="muted">עוד אין הקלטות. ההקלטות שהתלמיד/ה שולח/ת יופיעו כאן.</p>}
              {sessions.map((s) => {
                const analysis = parseAnalysis(s)
                return (
                  <article key={s.id} className="recording">
                    <header>
                      <strong>{pieceTitleOf(s.assignment_id)}</strong>
                      <time>{new Date(s.created_at).toLocaleString('he-IL', { dateStyle: 'medium', timeStyle: 'short' })}</time>
                      {s.status !== 'analyzed' && <span className={`status ${s.status}`}>{STATUS_LABEL[s.status]}</span>}
                    </header>
                    {analysis ? <AnalysisView analysis={analysis} /> : <p>{s.summary}</p>}
                  </article>
                )
              })}
            </section>
          </>
        )}
      </section>
    </div>
  )
}
