import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { api, parseAnalysis, type Assignment, type HomeworkTask, type Lesson, type PracticeSession, type Student } from '../../api/client'
import { useAuth } from '../auth/useAuth'
import { Feedback, Metric, MetricPair, TeacherMessage } from '../../ui/pipo/Cards'
import { PipoButton, ScreenHeader } from '../../ui/pipo/Controls'
import { TempoPerBar } from '../../ui/pipo/Charts'
import { barsPlayed, dayMonth, formatClock, firstName, hhmm, sessionBpm, taskLine, weekday } from '../../ui/pipo/format'

/**
 * One recording's report. `?view=family` is Figma "Record / 6 · דוח להורה" (and "Parent • 4"):
 * time played, bars played, what went well, how to help at home. `?view=teacher` is "Record / 7 · דוח למורה"
 * (and "Teacher • 6"): target vs average tempo and the tempo of every bar.
 */
export default function SessionReport() {
  const { sessionId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const view = params.get('view') ?? (user?.role === 'teacher' ? 'teacher' : 'family')

  const [session, setSession] = useState<PracticeSession | null>(null)
  const [student, setStudent] = useState<Student | null>(null)
  const [piece, setPiece] = useState<Assignment | null>(null)
  const [homework, setHomework] = useState<HomeworkTask | null>(null)
  const [nextLesson, setNextLesson] = useState<Lesson | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.listSessions().then((all) => {
      const s = all.find((x) => x.id === Number(sessionId))
      if (!s) { setError('הדוח לא נמצא'); return }
      setSession(s)
      api.getStudent(s.student_id).then(setStudent).catch(() => undefined)
      api.listAssignments(s.student_id).then((a) => setPiece(a.find((x) => x.id === s.assignment_id) ?? null)).catch(() => undefined)
      if (s.homework_id) api.listHomework(s.student_id).then((h) => setHomework(h.find((x) => x.id === s.homework_id) ?? null)).catch(() => undefined)
      api.listLessons(s.student_id).then((ls) => {
        const now = Date.now()
        setNextLesson(ls.filter((l) => l.status === 'scheduled' && new Date(l.starts_at).getTime() > now)
          .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0] ?? null)
      }).catch(() => undefined)
    }).catch((e) => setError(e.message))
  }, [sessionId])

  if (error) return <div className="pipo-screen"><ScreenHeader title="דוח" back /><p className="error" role="alert">{error}</p></div>
  if (!session) return <div className="pipo-screen"><ScreenHeader title="דוח" back /><p className="pipo-empty" aria-busy="true">טוען…</p></div>

  const analysis = parseAnalysis(session)
  const child = firstName(student?.name) || 'התלמיד/ה'
  const title = piece?.piece_title ?? homework?.title ?? 'נגינה חופשית'
  const line = homework ? taskLine(homework) : null
  const bpm = sessionBpm(analysis)
  const date = dayMonth(session.created_at)
  const back = () => navigate(-1)

  if (view === 'teacher') {
    const target = homework?.tempo_bpm ?? (analysis?.score_bpm ? Math.round(analysis.score_bpm) : null)
    const from = homework?.bar_from ?? 1
    const to = homework?.bar_to ?? analysis?.bar_bpm?.length ?? 0
    const bars = (analysis?.bar_bpm ?? []).slice(from - 1, to).map((b) => Math.round(b))
    const slow = bars.map((b, i) => ({ b, bar: from + i })).filter(({ b }) => target && b < target * 0.85)
    const next = slow.length
      ? `בתיבה ${slow[0].bar} הקצב ירד ל־${slow[0].b} פעימות בדקה. כדאי לתרגל את המעבר ${slow[0].bar > from ? `מתיבה ${slow[0].bar - 1} ` : ''}לתיבה ${slow[0].bar}.`
      : analysis?.problem_bars.length
        ? `כדאי לחזור על ${analysis.problem_bars.length === 1 ? `תיבה ${analysis.problem_bars[0]}` : `תיבות ${analysis.problem_bars.join(', ')}`}.`
        : analysis?.summary ?? session.summary
    return (
      <div className="pipo-screen">
        <ScreenHeader title={user?.role === 'teacher' ? `דוח ${date}` : 'דוח למורה'} back />
        <TeacherMessage tone="lilac" pose="analyzing" eyebrow={`התרגול של ${child}`} title={title} line={line} />
        <MetricPair>
          {bpm
            ? <Metric tone="soft" label="קצב ממוצע" value={`${bpm} BPM`} />
            : <Metric tone="soft" label="דיוק" value={analysis?.accuracy_percent != null ? `${Math.round(analysis.accuracy_percent)}%` : '—'} />}
          <Metric tone="butter" label="קצב היעד" value={target ? `${target} BPM` : '—'} />
        </MetricPair>
        {bars.length > 0 && <TempoPerBar bars={bars} target={target} firstBar={from} />}
        {next && <Feedback tone="soft" title="לשיעור הבא"><p>{next}</p></Feedback>}
        <div className="pipo-actions">
          {user?.role === 'teacher' && (
            <PipoButton variant="secondary" to={`/students/${session.student_id}/tasks/new`}>משימה חדשה {child === 'התלמיד/ה' ? '' : `ל${child}`}</PipoButton>
          )}
          <PipoButton onClick={back}>{user?.role === 'teacher' ? 'חזרה' : 'חזרה לסיכום'}</PipoButton>
        </div>
      </div>
    )
  }

  const played = barsPlayed(analysis, homework)
  const clean = analysis ? analysis.problem_bars.length === 0 : false
  const well = clean
    ? `${child} ניגן/ה את כל הקטע בלי לעצור ובלי טעויות שנשמעו.`
    : analysis?.summary ?? session.summary ?? 'הניתוח עוד לא מוכן.'
  const help = analysis?.practice_suggestions[0]
  return (
    <div className="pipo-screen">
      <ScreenHeader title={user?.role === 'parent' ? `דוח ${date}` : 'דוח להורה'} back />
      <TeacherMessage tone="mint" pose="well-done" eyebrow={`התרגול של ${child}`} title={title} line={line} />
      <MetricPair>
        <Metric tone="soft" label="זמן נגינה" value={formatClock(Math.round(analysis?.duration_seconds ?? 0))} />
        {played
          ? <Metric tone="butter" label="תיבות שנוגנו" value={played} />
          : <Metric tone="butter" label="קצב ממוצע" value={bpm ? `${bpm} BPM` : '—'} />}
      </MetricPair>
      <Feedback tone="white" title={`מה ${child} הצליח/ה לנגן?`}><p>{well}</p></Feedback>
      {help && <Feedback tone="note" title="איך אפשר לעזור בבית?"><p>{help}</p></Feedback>}
      {nextLesson && <p className="pipo-note is-center">השיעור הבא ב{weekday(nextLesson.starts_at)} בשעה {hhmm(nextLesson.starts_at)}</p>}
      <div className="pipo-actions">
        <PipoButton onClick={back}>{user?.role === 'parent' ? 'חזרה' : 'חזרה לסיכום'}</PipoButton>
      </div>
    </div>
  )
}
