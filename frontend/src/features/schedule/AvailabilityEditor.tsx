import { DAY_NAMES, fmtTime, type TimeWindow } from '../../api/schedule'

const TIMES = Array.from({ length: (22 - 7) * 4 + 1 }, (_, i) => 7 * 60 + i * 15) // 07:00–22:00
const DAYS = [0, 1, 2, 3, 4, 5] // Sunday–Friday

type Props = { value: TimeWindow[]; onChange: (w: TimeWindow[]) => void; idPrefix: string }

/** Weekly time ranges per day: "Monday 16:00–18:00, Wednesday 15:00–17:00". */
export default function AvailabilityEditor({ value, onChange, idPrefix }: Props) {
  const update = (i: number, patch: Partial<TimeWindow>) => {
    const next = value.map((w, j) => (j === i ? { ...w, ...patch } : w))
    const w = next[i]
    if (w.end_min <= w.start_min) next[i] = { ...w, end_min: Math.min(w.start_min + 60, 22 * 60) }
    onChange(next)
  }
  const add = (weekday: number) => onChange([...value, { weekday, start_min: 16 * 60, end_min: 18 * 60 }])
  const remove = (i: number) => onChange(value.filter((_, j) => j !== i))

  return (
    <div className="avail">
      {DAYS.map((d) => {
        const rows = value.map((w, i) => ({ w, i })).filter(({ w }) => w.weekday === d)
        return (
          <div key={d} className={`avail-day ${rows.length ? 'has' : ''}`}>
            <span className="avail-name" id={`${idPrefix}-day-${d}`}>{DAY_NAMES[d]}</span>
            <div className="avail-ranges">
              {rows.map(({ w, i }) => (
                <div key={i} className="avail-range" role="group" aria-labelledby={`${idPrefix}-day-${d}`}>
                  <select aria-label="משעה" value={w.start_min} onChange={(e) => update(i, { start_min: Number(e.target.value) })}>
                    {TIMES.slice(0, -1).map((t) => <option key={t} value={t}>{fmtTime(t)}</option>)}
                  </select>
                  <span aria-hidden="true">עד</span>
                  <select aria-label="עד שעה" value={w.end_min} onChange={(e) => update(i, { end_min: Number(e.target.value) })}>
                    {TIMES.filter((t) => t > w.start_min).map((t) => <option key={t} value={t}>{fmtTime(t)}</option>)}
                  </select>
                  <button type="button" className="icon-btn" onClick={() => remove(i)} aria-label={`הסרת הטווח ביום ${DAY_NAMES[d]}`}>×</button>
                </div>
              ))}
              <button type="button" className="link-btn" onClick={() => add(d)}>
                {rows.length ? '+ עוד טווח' : '+ מתאים לי ביום הזה'}
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
