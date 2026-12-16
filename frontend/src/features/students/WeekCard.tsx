import { useEffect, useState } from 'react'
import { weekApi, type BeforeAfter, type Week } from '../../api/week'
import PipoSays from '../../ui/PipoSays'
import WeekDots from '../../ui/WeekDots'

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'long' })
const lessonDate = (iso: string) =>
  new Date(iso).toLocaleString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

function pipoLine(w: Week, own: boolean): string {
  if (w.streak >= 5) return own ? `${w.streak} ימים ברצף! אני גאה בך.` : `${w.streak} ימים ברצף של תרגול. מגיע לזה כל הכבוד.`
  if (w.practice_days >= 3) return own ? 'שבוע טוב של תרגול. ממשיכים ככה.' : 'שבוע טוב של תרגול.'
  if (w.practice_days > 0) return own ? 'התחלה טובה. עוד הקלטה קצרה היום?' : 'יש כבר תרגול השבוע. עוד קצת וזה יורגש בשיעור.'
  return own ? 'השבוע עוד לא ניגנו יחד. חמש דקות מספיקות.' : 'השבוע עוד לא היה תרגול. חמש דקות ביום כבר עושות הבדל.'
}

function Listen({ item }: { item: BeforeAfter }) {
  const [urls, setUrls] = useState<{ first: string; latest: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => () => {
    if (urls) { URL.revokeObjectURL(urls.first); URL.revokeObjectURL(urls.latest) }
  }, [urls])

  async function load() {
    setLoading(true)
    try {
      const [first, latest] = await Promise.all([weekApi.recordingUrl(item.first_session_id), weekApi.recordingUrl(item.latest_session_id)])
      setUrls({ first, latest })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  const gain = Math.round(item.latest_accuracy - item.first_accuracy)
  return (
    <li className="before-after">
      <div className="ba-head">
        <strong>{item.piece_title}</strong>
        <span className={gain > 0 ? 'ba-gain' : 'muted'}>
          {gain > 0 ? <>שיפור של <bdi dir="ltr">{gain}%</bdi> בתווים</> : 'עוד עובדים על זה'}
        </span>
      </div>
      <div className={`ba-cols ${urls ? 'has-audio' : ''}`}>
        <div>
          <small>בהתחלה, {shortDate(item.first_at)}</small>
          <b dir="ltr">{Math.round(item.first_accuracy)}%</b>
          {urls && <audio controls preload="none" src={urls.first} aria-label="ההקלטה הראשונה" />}
        </div>
        <div>
          <small>עכשיו, {shortDate(item.latest_at)}</small>
          <b dir="ltr">{Math.round(item.latest_accuracy)}%</b>
          {urls && <audio controls preload="none" src={urls.latest} aria-label="ההקלטה האחרונה" />}
        </div>
      </div>
      {!urls && (
        <button type="button" className="link-btn" onClick={load} disabled={loading}>{loading ? 'טוען…' : 'לשמוע את ההבדל'}</button>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </li>
  )
}

/** The week at a glance, for the student (own) and their family. */
export default function WeekCard({ studentId, name, own }: { studentId: number; name: string; own: boolean }) {
  const [week, setWeek] = useState<Week | null>(null)
  useEffect(() => {
    weekApi.get(studentId).then(setWeek).catch(() => setWeek(null))
  }, [studentId])
  if (!week) return null

  const pct = week.homework_reps_goal ? Math.round((100 * week.homework_reps_done) / week.homework_reps_goal) : 0
  return (
    <section className="panel week-card" aria-labelledby="week-title">
      <h2 id="week-title">{own ? 'השבוע שלי' : `השבוע של ${name}`}</h2>
      <PipoSays mood={week.streak >= 3 ? 'cheer' : undefined}>{pipoLine(week, own)}</PipoSays>

      <div className="week-row">
        <WeekDots days={week.days} />
        <p className="week-stat">
          <b>{week.practice_days}</b> {week.practice_days === 1 ? 'יום תרגול' : 'ימי תרגול'}
          {week.streak >= 2 && <span className="week-streak">רצף של {week.streak} ימים</span>}
        </p>
      </div>

      {week.homework_reps_goal > 0 && (
        <div className="week-hw">
          <div className="week-hw-text">
            <span>שיעורי בית</span>
            <span><bdi dir="ltr">{week.homework_reps_done}/{week.homework_reps_goal}</bdi> חזרות נקיות</span>
          </div>
          <div className="week-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="התקדמות בשיעורי הבית">
            <span style={{ inlineSize: `${pct}%` }} />
          </div>
        </div>
      )}

      {week.last_lesson_learned && (
        <div className="week-lesson">
          <small>בשיעור האחרון{week.last_lesson_at && `, ${shortDate(week.last_lesson_at)}`}</small>
          <p>{week.last_lesson_learned}</p>
        </div>
      )}
      {week.next_lesson_at && <p className="muted week-next">השיעור הבא: {lessonDate(week.next_lesson_at)}</p>}

      {week.progress.length > 0 && (
        <div className="week-progress">
          <h3>איך זה נשמע עכשיו</h3>
          <ul>{week.progress.map((p) => <Listen key={p.assignment_id} item={p} />)}</ul>
        </div>
      )}
    </section>
  )
}
