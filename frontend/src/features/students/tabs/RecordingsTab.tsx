import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, parseAnalysis, type Assignment, type PracticeSession, type StudentReport } from '../../../api/client'
import AnalysisView from '../../practice/AnalysisView'
import ConcertResult from '../../practice/ConcertResult'

const STATUS_LABEL: Record<PracticeSession['status'], string> = { analyzed: 'נותח', failed: 'הניתוח נכשל', pending: 'בניתוח' }

/** What the app heard: a summary across recordings, then each recording with its analysis. */
export default function RecordingsTab({ studentId, canEdit }: { studentId: number; canEdit: boolean }) {
  const [sessions, setSessions] = useState<PracticeSession[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [report, setReport] = useState<StudentReport | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))
  useEffect(() => {
    Promise.all([api.listSessions(studentId), api.listAssignments(studentId), api.getReport(studentId)])
      .then(([s, a, r]) => {
        setSessions(s)
        setAssignments(a)
        setReport(r)
      })
      .catch(fail)
  }, [studentId])

  async function drill(sessionId: number) {
    try {
      const task = await api.drillFromRecording(sessionId)
      setNote(`נוסף לשיעורי הבית: ${task.title}`)
    } catch (err) {
      fail(err)
    }
  }

  const pieceTitleOf = (id: number | null) => assignments.find((a) => a.id === id)?.piece_title ?? 'תרגול חופשי'

  return (
    <div className="tab-body">
      {error && <p className="error" role="alert">{error}</p>}
      {note && <p className="notice" role="status">{note}</p>}
      {report && report.total_recordings > 0 && (
        <section className="panel summary">
          <h3>{canEdit ? 'סיכום למורה' : 'סיכום'}</h3>
          <p className="muted">{report.total_recordings} הקלטות, {report.total_practice_minutes} דקות נגינה</p>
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
        <h3>הקלטות</h3>
        {sessions.length === 0 && <p className="muted">עוד אין הקלטות.</p>}
        {sessions.map((s) => {
          const analysis = parseAnalysis(s)
          return (
            <article key={s.id} className="recording">
              <header>
                <strong>{pieceTitleOf(s.assignment_id)}</strong>
                <time>{new Date(s.created_at).toLocaleString('he-IL', { dateStyle: 'medium', timeStyle: 'short' })}</time>
                {s.mode === 'concert' && <span className="recording-tag">ריצת הופעה</span>}
                {s.status !== 'analyzed' && <span className={`status ${s.status}`}>{STATUS_LABEL[s.status]}</span>}
              </header>
              {analysis?.concert && <ConcertResult readiness={analysis.concert} compact />}
              {analysis
                ? <AnalysisView analysis={analysis} onDrill={canEdit && analysis.problem_bars.length ? () => drill(s.id) : undefined} />
                : <p>{s.summary}</p>}
              {s.status === 'analyzed' && s.mode !== 'concert' && (
                <div className="recording-reports">
                  <Link className="link-btn" to={`/reports/${s.id}/${canEdit ? 'teacher' : 'parent'}`}>
                    {canEdit ? 'דוח למורה: קצב לפי תיבה' : 'הדוח להורים'}
                  </Link>
                  {canEdit && <Link className="link-btn" to={`/reports/${s.id}/parent`}>מה ההורים רואים</Link>}
                </div>
              )}
            </article>
          )
        })}
      </section>
    </div>
  )
}
