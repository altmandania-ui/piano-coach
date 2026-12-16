import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, parseAnalysis, type Assignment, type PracticeSession, type Student, type StudentReport } from '../api'
import AnalysisView from '../components/AnalysisView'
import StudentForm from '../components/StudentForm'
import HomeworkTab from '../components/tabs/HomeworkTab'
import LessonsTab from '../components/tabs/LessonsTab'
import ProgramTab from '../components/tabs/ProgramTab'

const STATUS_LABEL: Record<PracticeSession['status'], string> = { analyzed: 'נותח', failed: 'הניתוח נכשל', pending: 'בניתוח' }

type Tab = 'lessons' | 'homework' | 'program' | 'recordings'
const TABS: { id: Tab; label: string }[] = [
  { id: 'lessons', label: 'שיעורים' },
  { id: 'homework', label: 'שיעורי בית' },
  { id: 'program', label: 'תוכנית שנתית' },
  { id: 'recordings', label: 'הקלטות' },
]

type Props = { studentId: number; canEdit: boolean; backTo?: string; showCode?: boolean; initialTab?: Tab }

/** Everything about one student. The teacher can edit; the student and parents read. */
export default function StudentDetail({ studentId, canEdit, backTo, showCode, initialTab = 'lessons' }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [drillNote, setDrillNote] = useState<string | null>(null)
  const [student, setStudent] = useState<Student | null>(null)
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [sessions, setSessions] = useState<PracticeSession[]>([])
  const [report, setReport] = useState<StudentReport | null>(null)
  const [pieceTitle, setPieceTitle] = useState('')
  const [pieceNotes, setPieceNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [editingDetails, setEditingDetails] = useState(false)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  const load = useCallback(() => {
    Promise.all([api.getStudent(studentId), api.listAssignments(studentId), api.listSessions(studentId), api.getReport(studentId)])
      .then(([st, a, ss, r]) => {
        setStudent(st)
        setAssignments(a)
        setSessions(ss)
        setReport(r)
        setError(null)
      })
      .catch(fail)
  }, [studentId])

  useEffect(load, [load])

  async function addAssignment(e: React.FormEvent) {
    e.preventDefault()
    if (!pieceTitle.trim()) return
    try {
      await api.createAssignment(studentId, pieceTitle.trim(), pieceNotes.trim())
      setPieceTitle('')
      setPieceNotes('')
      load()
    } catch (err) {
      fail(err)
    }
  }

  async function attachScore(a: Assignment, file: File | undefined) {
    if (!file) return
    try {
      await api.uploadReference(a.id, file)
      load()
    } catch (err) {
      fail(err)
    }
  }

  async function drill(sessionId: number) {
    try {
      const task = await api.drillFromRecording(sessionId)
      setDrillNote(`נוסף לשיעורי הבית: ${task.title}`)
    } catch (err) {
      fail(err)
    }
  }

  const pieceTitleOf = (id: number | null) => assignments.find((a) => a.id === id)?.piece_title ?? 'תרגול חופשי'

  return (
    <div className="page detail">
      {backTo && <Link className="back" to={backTo}>חזרה לרשימה</Link>}
      {error && <p className="error" role="alert">{error}</p>}
      {student && (
        <div className="student-head">
          <h2 className="student-name">{student.name}</h2>
          {student.level && <p className="muted">{student.level}{student.age ? `, גיל ${student.age}` : ''}</p>}
          {showCode && (
            <p className="family-code">קוד משפחה להרשמה: <strong dir="ltr">{student.family_code}</strong></p>
          )}
        </div>
      )}
      {student && canEdit && (
        <section className="panel student-details">
          {editingDetails ? (
            <StudentForm
              initial={student}
              submitLabel="שמירה"
              onCancel={() => setEditingDetails(false)}
              onSubmit={async (details) => {
                setStudent(await api.updateStudent(studentId, details))
                setEditingDetails(false)
              }}
            />
          ) : (
            <>
              <dl className="details-list">
                <dt>רמה</dt><dd>{student.level ?? '—'}</dd>
                <dt>גיל</dt><dd>{student.age ?? '—'}</dd>
                <dt>הורה</dt><dd>{student.parent_name ?? '—'}</dd>
                <dt>טלפון</dt><dd dir="ltr">{student.parent_phone ? <a href={`tel:${student.parent_phone}`}>{student.parent_phone}</a> : '—'}</dd>
                {student.notes && <><dt>הערות</dt><dd className="details-notes">{student.notes}</dd></>}
              </dl>
              <button className="btn" onClick={() => setEditingDetails(true)}>עריכת פרטים</button>
            </>
          )}
        </section>
      )}
      <div className="tabs-strip" role="tablist" aria-label="מידע על התלמיד/ה">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>

      {tab === 'lessons' && <LessonsTab studentId={studentId} canEdit={canEdit} />}
      {tab === 'homework' && <HomeworkTab studentId={studentId} canEdit={canEdit} canTick />}
      {tab === 'program' && <ProgramTab studentId={studentId} canEdit={canEdit} />}
      {tab === 'recordings' && (
        <div className="tab-body">
          {drillNote && <p className="notice" role="status">{drillNote}</p>}
            {report && report.total_recordings > 0 && (
                <section className="panel summary">
                  <h3>{canEdit ? 'סיכום למורה' : 'סיכום'}</h3>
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
                {assignments.length === 0 && <p className="muted">{canEdit ? 'עוד אין תרגילים. הוסיפו יצירה וצרפו את התווים שלה כקובץ MIDI.' : 'עוד אין תרגילים.'}</p>}
                <ul className="assignments">
                  {assignments.map((a) => (
                    <li key={a.id}>
                      <div>
                        <strong>{a.piece_title}</strong>
                        {a.notes && <p className="muted">{a.notes}</p>}
                      </div>
                      {canEdit && (
                        <label className={`file ${a.reference_midi_path ? 'attached' : ''}`}>
                          {a.reference_midi_path ? 'התווים צורפו (החלפה)' : 'צירוף תווים (MIDI)'}
                          <input type="file" accept=".mid,.midi,audio/midi" onChange={(e) => attachScore(a, e.target.files?.[0])} />
                        </label>
                      )}
                    </li>
                  ))}
                </ul>
                {canEdit && <form onSubmit={addAssignment} className="stack-form">
                  <input value={pieceTitle} onChange={(e) => setPieceTitle(e.target.value)} placeholder="שם היצירה" aria-label="שם היצירה" />
                  <input value={pieceNotes} onChange={(e) => setPieceNotes(e.target.value)} placeholder="הנחיות לתלמיד/ה (לא חובה)" aria-label="הנחיות" />
                  <button type="submit" className="btn">הוספת תרגיל</button>
                </form>}
              </section>
  
              <section className="panel">
                <h3>הקלטות</h3>
                {sessions.length === 0 && <p className="muted">עוד אין הקלטות.</p>}
                {sessions.map((s) => {
                  const analysis = parseAnalysis(s)
                  return (
                    <article key={s.id} className="recording">
                      <header>
                        <strong>{pieceTitleOf(s.assignment_id)}</strong>
                        <time>{new Date(s.created_at).toLocaleString('he-IL', { dateStyle: 'medium', timeStyle: 'short' })}</time>
                        {s.status !== 'analyzed' && <span className={`status ${s.status}`}>{STATUS_LABEL[s.status]}</span>}
                      </header>
                      {analysis ? <AnalysisView analysis={analysis} onDrill={canEdit && analysis.problem_bars.length ? () => drill(s.id) : undefined} /> : <p>{s.summary}</p>}
                    </article>
                  )
                })}
              </section>
        </div>
      )}
    </div>
  )
}
