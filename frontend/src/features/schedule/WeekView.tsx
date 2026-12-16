import { DAY_NAMES, fmtTime, type Slot } from '../../api/schedule'

/** The week as a list of days with their lessons: readable on a phone, columns on a wide screen. */
export default function WeekView({ slots, highlight }: { slots: Slot[]; highlight?: Set<number> }) {
  const days = [0, 1, 2, 3, 4, 5].filter((d) => slots.some((s) => s.weekday === d))
  if (days.length === 0) return <p className="muted">אין עדיין שיעורים בלו״ז.</p>
  return (
    <div className="week">
      {days.map((d) => (
        <section key={d} className="week-day" aria-label={`יום ${DAY_NAMES[d]}`}>
          <h4>{DAY_NAMES[d]}</h4>
          <ol>
            {slots.filter((s) => s.weekday === d).sort((a, b) => a.start_min - b.start_min).map((s) => (
              <li key={s.student_id} className={highlight?.has(s.student_id) ? 'moved' : ''}>
                <time dir="ltr">{fmtTime(s.start_min)}–{fmtTime(s.end_min)}</time>
                <span>{s.student_name}</span>
                {s.locked && <span className="lock" title="נקבע ידנית">קבוע</span>}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}
