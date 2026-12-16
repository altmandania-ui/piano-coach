import { useEffect, useState } from 'react'
import { calendarApi, type CalendarSettings } from '../../api/calendar'
import { useAuth } from '../auth/useAuth'

const ALARMS: { value: number | null; label: string }[] = [
  { value: null, label: 'בלי תזכורת' },
  { value: 15, label: 'רבע שעה לפני' },
  { value: 30, label: 'חצי שעה לפני' },
  { value: 60, label: 'שעה לפני' },
  { value: 180, label: 'שלוש שעות לפני' },
  { value: 1440, label: 'יום לפני' },
]
const DAYS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש']
const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

/** Reminders through the phone's own calendar: subscribe once, and lessons and practice times show up with alerts. */
export default function RemindersCard() {
  const { user } = useAuth()
  const [settings, setSettings] = useState<CalendarSettings | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    calendarApi.get().then(setSettings).catch((e) => setError(e.message))
  }, [])
  // Arriving from the schedule's "add to calendar" link: scroll here once the card has loaded.
  const loaded = settings !== null
  useEffect(() => {
    if (loaded && window.location.hash === '#reminders') document.getElementById('reminders')?.scrollIntoView({ block: 'start' })
  }, [loaded])
  if (!user || !settings) return error ? <p className="error" role="alert">{error}</p> : null

  const practice = user.role !== 'teacher'
  const httpsUrl = `${window.location.origin}${settings.feed_path}`
  const webcalUrl = httpsUrl.replace(/^https?:/, 'webcal:')
  const googleUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`
  const local = /^(localhost|127\.|192\.168\.|10\.)/.test(window.location.hostname)

  async function save(next: CalendarSettings, message: string) {
    setSettings(next)
    setError(null)
    try {
      const { lesson_alarm_minutes, practice_days, practice_time } = next
      setSettings(await calendarApi.save({ lesson_alarm_minutes, practice_days, practice_time }))
      setSaved(message)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  function toggleDay(d: number) {
    const days = settings!.practice_days.includes(d) ? settings!.practice_days.filter((x) => x !== d) : [...settings!.practice_days, d].sort()
    save({ ...settings!, practice_days: days, practice_time: settings!.practice_time ?? '17:00' }, 'ימי התרגול נשמרו')
  }

  async function copy() {
    await navigator.clipboard.writeText(httpsUrl).catch(() => undefined)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function reset() {
    try {
      setSettings(await calendarApi.reset())
      setConfirmReset(false)
      setSaved('נוצר קישור חדש. הקישור הקודם הפסיק לעבוד.')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <section className="panel reminders" id="reminders" aria-labelledby="reminders-title">
      <h2 id="reminders-title">תזכורות ויומן</h2>
      <p className="muted">
        {user.role === 'teacher'
          ? 'כל השיעורים נכנסים ליומן בטלפון, עם התראה לפני כל שיעור. ביטולים מתעדכנים לבד.'
          : 'השיעורים נכנסים ליומן בטלפון עם התראה לפני כל שיעור, ואפשר להוסיף תזכורת קבועה לתרגל.'}
      </p>

      <div className="form-actions">
        <a className="btn primary" href={webcalUrl}>הוספה ליומן בטלפון</a>
        <a className="btn" href={googleUrl} target="_blank" rel="noreferrer">Google Calendar</a>
        <button type="button" className="btn ghost" onClick={copy}>{copied ? 'הועתק' : 'העתקת הקישור'}</button>
      </div>
      {local && (
        <p className="hint-note">כרגע האפליקציה רצה על המחשב, אז רק היומן במחשב הזה יכול להירשם. כשהיא תעלה לאינטרנט זה יעבוד גם בטלפון.</p>
      )}

      <label className="field">
        <span>תזכורת לפני שיעור</span>
        <select value={settings.lesson_alarm_minutes ?? ''}
          onChange={(e) => save({ ...settings, lesson_alarm_minutes: e.target.value ? Number(e.target.value) : null }, 'התזכורת לשיעורים נשמרה')}>
          {ALARMS.map((a) => <option key={a.label} value={a.value ?? ''}>{a.label}</option>)}
        </select>
      </label>

      {practice && (
        <fieldset className="field-group practice-reminder">
          <legend>תזכורת לתרגל</legend>
          <div className="day-toggles" role="group" aria-label="ימי התרגול">
            {DAYS.map((d, i) => (
              <button key={d} type="button" aria-pressed={settings.practice_days.includes(i)} aria-label={`יום ${DAY_NAMES[i]}`}
                onClick={() => toggleDay(i)}>{d}</button>
            ))}
          </div>
          {settings.practice_days.length > 0 && (
            <label className="field time-field">
              <span>בשעה</span>
              <input type="time" dir="ltr" value={settings.practice_time ?? '17:00'}
                onChange={(e) => e.target.value && save({ ...settings, practice_time: e.target.value }, 'שעת התרגול נשמרה')} />
            </label>
          )}
        </fieldset>
      )}

      <p className="saved-note" role="status">{saved}</p>
      {error && <p className="error" role="alert">{error}</p>}

      <details className="reset-link">
        <summary>הקישור הגיע למישהו שלא צריך?</summary>
        <p className="muted">אפשר ליצור קישור חדש. היומנים שנרשמו בקישור הקודם יפסיקו להתעדכן, וצריך להירשם שוב.</p>
        {confirmReset
          ? <div className="form-actions"><button type="button" className="btn danger" onClick={reset}>כן, ליצור קישור חדש</button>
              <button type="button" className="btn ghost" onClick={() => setConfirmReset(false)}>ביטול</button></div>
          : <button type="button" className="btn" onClick={() => setConfirmReset(true)}>יצירת קישור חדש</button>}
      </details>
    </section>
  )
}
