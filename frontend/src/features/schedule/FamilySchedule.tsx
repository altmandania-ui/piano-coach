import { Link } from 'react-router'
import { useEffect, useState } from 'react'
import { api, type Lesson, type Student } from '../../api/client'
import AvailabilityEditor from './AvailabilityEditor'
import { scheduleApi, type Slot, type TimeWindow } from '../../api/schedule'
import { useAuth } from '../auth/useAuth'
import LocationCard from '../studio/LocationCard'

const fmt = (iso: string) => new Date(iso).toLocaleString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

function ChildSchedule({ student, slot }: { student: Student; slot: Slot | undefined }) {
  const [windows, setWindows] = useState<TimeWindow[]>([])
  const [upcoming, setUpcoming] = useState<Lesson[]>([])
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    scheduleApi.getAvailability(student.id).then(setWindows).catch((e) => setError(e.message))
    api.listLessons(student.id).then((ls) => {
      const now = new Date()
      setUpcoming(ls.filter((l) => l.status === 'scheduled' && new Date(l.starts_at) >= now)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 4))
    }).catch((e) => setError(e.message))
  }, [student.id])

  async function save() {
    try {
      setWindows(await scheduleApi.setAvailability(student.id, windows))
      setSaved(true)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="page narrow-page">
      <section className="panel next-lesson">
        <h3>השיעור הקבוע</h3>
        {slot ? <p className="big-slot">{slot.label}</p> : <p className="muted">המורה עוד לא קבעה זמן קבוע. הזינו מתי נוח לכם, והיא תבנה את הלו״ז.</p>}
        <Link className="link-btn schedule-calendar-link" to="/account#reminders">הוספה ליומן בטלפון ותזכורות</Link>
        {upcoming.length > 0 && (
          <>
            <h4 className="sub">השיעורים הקרובים</h4>
            <ul className="plain-list">{upcoming.map((l) => <li key={l.id}>{fmt(l.starts_at)}</li>)}</ul>
          </>
        )}
        <LocationCard compact />
      </section>

      <section className="panel">
        <h3>מתי נוח {student.name ? `ל${student.name}` : ''}?</h3>
        <p className="muted">סמנו את כל הזמנים שמתאימים בכל שבוע. ככל שיש יותר אפשרויות, קל יותר למצוא זמן לכולם.</p>
        <AvailabilityEditor idPrefix={`avail-${student.id}`} value={windows} onChange={(w) => { setWindows(w); setSaved(false) }} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" onClick={save}>{saved ? 'נשמר ✓' : 'שמירת הזמינות'}</button>
      </section>
    </div>
  )
}

/** Student or parent: the fixed weekly lesson, upcoming dates, and when it suits them. */
export default function FamilySchedule() {
  const { user } = useAuth()
  const [slots, setSlots] = useState<Slot[]>([])
  const [childId, setChildId] = useState<number | null>(null)
  useEffect(() => {
    scheduleApi.weekly().then(setSlots).catch(() => undefined)
  }, [])
  const kids = user?.students ?? []
  const current = kids.find((k) => k.id === childId) ?? kids[0]
  if (!current) return <p className="muted">החשבון לא מקושר לתלמיד/ה.</p>
  return (
    <>
      {kids.length > 1 && (
        <nav className="child-switch" aria-label="בחירת ילד/ה">
          {kids.map((k) => (
            <button key={k.id} className={k.id === current.id ? 'active' : ''} onClick={() => setChildId(k.id)}>{k.name}</button>
          ))}
        </nav>
      )}
      <ChildSchedule key={current.id} student={current} slot={slots.find((s) => s.student_id === current.id)} />
    </>
  )
}
