import { Link } from 'react-router'
import { useCallback, useEffect, useState } from 'react'
import { api, type Student } from '../../api/client'
import AvailabilityEditor from './AvailabilityEditor'
import WeekView from './WeekView'
import { scheduleApi, type Holiday, type Proposal, type Slot, type TimeWindow, type YearSettings } from '../../api/schedule'

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'short' })

export default function TeacherSchedule() {
  const [weekly, setWeekly] = useState<Slot[]>([])
  const [hours, setHours] = useState<TimeWindow[]>([])
  const [settings, setSettings] = useState<YearSettings>({ year_start: null, year_end: null, buffer_minutes: 0 })
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [students, setStudents] = useState<(Student & { windows: number })[]>([])
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [holiday, setHoliday] = useState({ name: '', start_date: '', end_date: '' })
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))
  const ok = (m: string) => {
    setError(null)
    setMessage(m)
  }

  const load = useCallback(() => {
    Promise.all([scheduleApi.weekly(), scheduleApi.getHours(), scheduleApi.getSettings(), scheduleApi.listHolidays(), api.listStudents()])
      .then(async ([w, h, s, hol, st]) => {
        setWeekly(w)
        setHours(h)
        setSettings(s)
        setHolidays(hol)
        const counts = await Promise.all(st.map((x) => scheduleApi.getAvailability(x.id)))
        setStudents(st.map((x, i) => ({ ...x, windows: counts[i].length })))
      })
      .catch(fail)
  }, [])
  useEffect(load, [load])

  async function saveHours() {
    try {
      setHours(await scheduleApi.setHours(hours))
      ok('שעות העבודה נשמרו')
    } catch (e) {
      fail(e)
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault()
    try {
      await scheduleApi.setSettings(settings)
      ok('הגדרות השנה נשמרו')
    } catch (err) {
      fail(err)
    }
  }

  async function addHoliday(e: React.FormEvent) {
    e.preventDefault()
    try {
      await scheduleApi.addHoliday({ ...holiday, end_date: holiday.end_date || holiday.start_date })
      setHoliday({ name: '', start_date: '', end_date: '' })
      setHolidays(await scheduleApi.listHolidays())
    } catch (err) {
      fail(err)
    }
  }

  async function removeHoliday(id: number) {
    try {
      await scheduleApi.deleteHoliday(id)
      setHolidays(await scheduleApi.listHolidays())
    } catch (err) {
      fail(err)
    }
  }

  async function build() {
    setBusy(true)
    setMessage(null)
    try {
      setProposal(await scheduleApi.solve())
      setError(null)
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  async function approve() {
    if (!proposal) return
    try {
      setWeekly(await scheduleApi.saveWeekly(proposal.slots.map((s) => ({ student_id: s.student_id, weekday: s.weekday, start_min: s.start_min, locked: s.locked }))))
      setProposal(null)
      ok('הלו״ז השבועי נשמר. עכשיו אפשר ליצור את השיעורים לכל השנה.')
    } catch (e) {
      fail(e)
    }
  }

  async function generate() {
    try {
      const { created } = await scheduleApi.generateYear()
      ok(`נוצרו ${created} שיעורים עד סוף השנה. התלמידים וההורים יראו אותם בלוח שלהם.`)
    } catch (e) {
      fail(e)
    }
  }

  const missing = students.filter((s) => s.windows === 0)
  const changed = new Set(
    (proposal?.slots ?? []).filter((p) => {
      const cur = weekly.find((w) => w.student_id === p.student_id)
      return !cur || cur.weekday !== p.weekday || cur.start_min !== p.start_min
    }).map((p) => p.student_id),
  )

  return (
    <div className="page schedule-page">
      <h1>לו״ז שנתי</h1>
      <Link className="link-btn schedule-calendar-link" to="/account#reminders">הוספה ליומן בטלפון ותזכורות</Link>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="notice" role="status">{message}</p>}

      <section className="panel">
        <h3>הלו״ז השבועי</h3>
        {proposal ? (
          <>
            <p className="muted">הצעה חדשה. תלמידים שהזמן שלהם השתנה מסומנים.</p>
            <WeekView slots={proposal.slots} highlight={changed} />
            {proposal.unplaced.length > 0 && (
              <div className="unplaced">
                <h4>לא נמצא זמן עבור</h4>
                <ul>{proposal.unplaced.map((u) => <li key={u.student_id}><strong>{u.student_name}</strong>: {u.reason}</li>)}</ul>
              </div>
            )}
            <div className="form-actions">
              <button className="btn primary" onClick={approve}>אישור ושמירה</button>
              <button className="btn ghost" onClick={() => setProposal(null)}>ביטול</button>
            </div>
          </>
        ) : (
          <>
            <WeekView slots={weekly} />
            <div className="form-actions wrap">
              <button className="btn primary" onClick={build} disabled={busy}>{busy ? 'בונה…' : 'בנייה אוטומטית מהזמינות'}</button>
              {weekly.length > 0 && <button className="btn" onClick={generate}>יצירת שיעורים לכל השנה</button>}
            </div>
          </>
        )}
      </section>

      <section className="panel">
        <h3>זמינות התלמידים</h3>
        <p className="muted">
          {students.length - missing.length} מתוך {students.length} הזינו זמינות.
          {missing.length > 0 && ` חסרים: ${missing.map((s) => s.name).join(', ')}.`}
        </p>
      </section>

      <section className="panel">
        <h3>שעות העבודה שלי</h3>
        <AvailabilityEditor idPrefix="hours" value={hours} onChange={setHours} />
        <button className="btn" onClick={saveHours}>שמירת שעות העבודה</button>
      </section>

      <section className="panel">
        <h3>שנת הלימודים</h3>
        <form onSubmit={saveSettings} className="settings-form">
          <label className="field"><span>תחילת השנה</span>
            <input type="date" value={settings.year_start ?? ''} onChange={(e) => setSettings({ ...settings, year_start: e.target.value || null })} />
          </label>
          <label className="field"><span>סוף השנה</span>
            <input type="date" value={settings.year_end ?? ''} onChange={(e) => setSettings({ ...settings, year_end: e.target.value || null })} />
          </label>
          <label className="field"><span>הפסקה בין שיעורים (דקות)</span>
            <select value={settings.buffer_minutes} onChange={(e) => setSettings({ ...settings, buffer_minutes: Number(e.target.value) })}>
              {[0, 5, 10, 15].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <button className="btn">שמירה</button>
        </form>

        <h4 className="sub">חגים וחופשות (אין שיעורים)</h4>
        <ul className="holidays">
          {holidays.map((h) => (
            <li key={h.id}>
              <span>{h.name}</span>
              <span className="muted">{fmtDate(h.start_date)}{h.end_date !== h.start_date && `–${fmtDate(h.end_date)}`}</span>
              <button className="icon-btn" onClick={() => removeHoliday(h.id)} aria-label={`מחיקת ${h.name}`}>×</button>
            </li>
          ))}
        </ul>
        <form onSubmit={addHoliday} className="holiday-form">
          <input required placeholder="שם, למשל: חנוכה" aria-label="שם החג" value={holiday.name} onChange={(e) => setHoliday({ ...holiday, name: e.target.value })} />
          <label className="field"><span>מתאריך</span>
            <input type="date" required value={holiday.start_date} onChange={(e) => setHoliday({ ...holiday, start_date: e.target.value })} />
          </label>
          <label className="field"><span>עד תאריך</span>
            <input type="date" value={holiday.end_date} min={holiday.start_date} onChange={(e) => setHoliday({ ...holiday, end_date: e.target.value })} />
          </label>
          <button className="btn">הוספה</button>
        </form>
      </section>
    </div>
  )
}
