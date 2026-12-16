import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { todayApi, type Today } from '../../api/today'
import PipoSays from '../../ui/PipoSays'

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

/** The teacher's first screen: what's on today, what came in, and who needs a nudge. */
export default function TeacherToday() {
  const [today, setToday] = useState<Today | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    todayApi.get().then(setToday).catch((e) => setError(e.message))
  }, [])

  const date = today
    ? new Date(`${today.date}T12:00:00`).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })
    : ''

  return (
    <div className="page narrow-page today">
      <header className="today-head">
        <h1>היום</h1>
        {date && <p className="muted">{date}</p>}
      </header>
      {today && <PipoSays>{summary(today)}</PipoSays>}
      {error && <p className="error" role="alert">{error}</p>}
      {!today && !error && <p className="muted" aria-busy="true">טוען…</p>}

      {today && (
        <>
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
