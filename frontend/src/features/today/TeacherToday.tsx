import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, parseAnalysis, type Student } from '../../api/client'
import { todayApi, type Today } from '../../api/today'
import { weekApi } from '../../api/week'
import { useAuth } from '../auth/useAuth'
import { Feedback, SectionTitle, StudentRow, TeacherMessage } from '../../ui/pipo/Cards'
import { PipoButton } from '../../ui/pipo/Controls'
import { dayAndDate, dots, firstName, greeting, when } from '../../ui/pipo/format'

type Practice = { done: number; goal: number }

/** Practice days this week for each student, for "3 ימי תרגול מתוך 4". */
function usePracticeDays(students: Student[]): Record<number, Practice> {
  const [days, setDays] = useState<Record<number, Practice>>({})
  useEffect(() => {
    students.forEach((s) => weekApi.get(s.id)
      .then((w) => setDays((d) => ({ ...d, [s.id]: { done: w.days.filter((x) => x.practised).length, goal: w.practice_goal_days ?? 4 } })))
      .catch(() => undefined))
  }, [students])
  return days
}

/** The teacher's hint for the next lesson: the first suggestion from the student's latest recording. */
function useNextLessonHint(studentId: number | null): string | null {
  const [hint, setHint] = useState<string | null>(null)
  useEffect(() => {
    if (!studentId) return
    api.listSessions(studentId).then((ss) => {
      const a = ss[0] && parseAnalysis(ss[0])
      setHint(a?.practice_suggestions[0] ?? a?.summary ?? null)
    }).catch(() => setHint(null))
  }, [studentId])
  return hint
}

const STATUS: Record<string, string> = {
  done: 'התקיים',
  cancelled_by_teacher: 'בוטל על ידי המורה',
  cancelled_early: 'בוטל מראש',
  cancelled_late: 'בוטל ביום השיעור',
}

const time = (iso: string) => iso.slice(11, 16)
const ago = (iso: string) => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  return days === 0 ? 'היום' : days === 1 ? 'אתמול' : `לפני ${days} ימים`
}

function summary(t: Today): string {
  const lessons = t.lessons.filter((l) => !l.status.startsWith('cancelled')).length
  const parts = [lessons === 0 ? 'אין שיעורים היום' : lessons === 1 ? 'שיעור אחד היום' : `${lessons} שיעורים היום`]
  const toCheck = t.recent_recordings.filter((r) => r.problem_bars > 0).length
  if (toCheck) parts.push(toCheck === 1 ? 'הקלטה אחת עם תיבות לבדוק' : `${toCheck} הקלטות עם תיבות לבדוק`)
  if (t.quiet_students.length) parts.push(t.quiet_students.length === 1 ? 'תלמיד/ה אחד/ת שלא הקליט/ה השבוע' : `${t.quiet_students.length} תלמידים שלא הקליטו השבוע`)
  const last = parts.at(-1)!
  const and = /^\d/.test(last) ? 'ו-' : 'ו' // Hebrew writes "ו-4", not "ו4"
  return parts.length === 1 ? `${last}.` : `${parts.slice(0, -1).join(', ')} ${and}${last}.`
}

/**
 * The teacher's first screen, Figma "Teacher • 1 / היום שלי": the newest recording, my students with
 * their practice days, a hint for the next lesson; then today's lessons and who needs a nudge.
 */
export default function TeacherToday() {
  const { user } = useAuth()
  const [today, setToday] = useState<Today | null>(null)
  const [students, setStudents] = useState<Student[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    todayApi.get().then(setToday).catch((e) => setError(e.message))
    api.listStudents().then(setStudents).catch(() => undefined)
  }, [])

  const practice = usePracticeDays(students)
  const newest = today?.recent_recordings[0]
  const focusId = newest?.student_id ?? students[0]?.id ?? null
  const focus = students.find((s) => s.id === focusId)
  const focusName = firstName(focus?.name ?? newest?.student_name)
  const hint = useNextLessonHint(focusId)

  return (
    <div className="pipo-screen today">
      <div>
        <p className="pipo-kicker">אזור המורה {'  /  '} {today ? dayAndDate(today.date) : ''}</p>
        <h1 className="pipo-hello">{greeting()}, {firstName(user?.name)}</h1>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!today && !error && <p className="pipo-empty" aria-busy="true">טוען…</p>}

      {today && (
        <>
          {newest ? (
            <Link className="pipo-card-link" to={`/report/${newest.session_id}?view=teacher`}>
              <TeacherMessage tone="lilac" pose="welcome" eyebrow={`הקלטה חדשה מ${firstName(newest.student_name)}`}
                title={newest.piece_title} line={dots(when(newest.created_at), newest.accuracy_percent != null && `${Math.round(newest.accuracy_percent)}% דיוק`)} />
            </Link>
          ) : (
            <TeacherMessage tone="lilac" pose="ready" eyebrow="היום" title="אין הקלטות חדשות" line={summary(today)} />
          )}

          {students.length > 0 && (
            <>
              <SectionTitle>התלמידים שלי</SectionTitle>
              <div className="pipo-list">
                {students.map((s) => (
                  <StudentRow key={s.id} name={s.name} to={`/students/${s.id}/progress`}
                    detail={practice[s.id] ? `${practice[s.id].done} ימי תרגול מתוך ${practice[s.id].goal}` : undefined} />
                ))}
              </div>
            </>
          )}

          {hint && focusName && <Feedback tone="note" title={`לקראת השיעור של ${focusName}`}><p>{hint}</p></Feedback>}
          {focusId && (
            <div className="pipo-actions">
              <PipoButton variant="secondary" to={`/students/${focusId}/progress`}>להתקדמות של {focusName}</PipoButton>
              <PipoButton to={`/students/${focusId}/tasks/new`}>משימה חדשה ל{focusName}</PipoButton>
            </div>
          )}

          <section className="today-block" aria-labelledby="t-lessons">
            <h2 id="t-lessons">שיעורים</h2>
            {today.lessons.length === 0 ? (
              <p className="muted">אין שיעורים היום. <Link to="/schedule">ללו״ז</Link></p>
            ) : (
              <ol className="today-list">
                {today.lessons.map((l) => (
                  <li key={l.lesson_id}>
                    <Link to={l.status === 'scheduled' ? `/lessons/${l.lesson_id}/record` : `/students/${l.student_id}`}
                      className={l.status.startsWith('cancelled') ? 'is-cancelled' : ''}>
                      <time dir="ltr">{time(l.starts_at)}</time>
                      <span className="today-name">{l.student_name}</span>
                      {STATUS[l.status] && <span className="today-tag">{STATUS[l.status]}</span>}
                      {l.status === 'scheduled' && <span className="today-tag rec">הקלטה</span>}
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="today-block" aria-labelledby="t-rec">
            <h2 id="t-rec">הקלטות מהשבוע</h2>
            {today.recent_recordings.length === 0 ? (
              <p className="muted">השבוע עוד לא נשלחו הקלטות.</p>
            ) : (
              <ul className="today-list">
                {today.recent_recordings.map((r) => (
                  <li key={r.session_id}>
                    <Link to={`/students/${r.student_id}?tab=recordings`}>
                      <span className="today-name">
                        {r.student_name}
                        <small>{r.piece_title}, {ago(r.created_at)}</small>
                      </span>
                      {r.accuracy_percent !== null && <span className="today-score">{Math.round(r.accuracy_percent)}%</span>}
                      {r.problem_bars > 0 && <span className="today-tag warn">{r.problem_bars === 1 ? 'תיבה אחת לבדוק' : `${r.problem_bars} תיבות לבדוק`}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {today.quiet_students.length > 0 && (
            <section className="today-block" aria-labelledby="t-quiet">
              <h2 id="t-quiet">לא הקליטו השבוע</h2>
              <ul className="quiet-list">
                {today.quiet_students.map((q) => (
                  <li key={q.student_id}>
                    <Link to={`/students/${q.student_id}`}>
                      {q.student_name}
                      <small>{q.days_since === null ? 'עוד לא הקליט/ה' : `${q.days_since} ימים`}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
