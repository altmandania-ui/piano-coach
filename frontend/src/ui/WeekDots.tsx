import { useState } from 'react'
import type { WeekDay } from '../api/week'

const LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש']
const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

/** Sunday to Saturday: a filled key for each day with a recording. */
export default function WeekDots({ days }: { days: WeekDay[] }) {
  const [today] = useState(() => new Date().toLocaleDateString('en-CA')) // YYYY-MM-DD, local
  return (
    <ol className="week-dots" aria-label="ימי תרגול השבוע">
      {days.map((d, i) => {
        const future = d.date > today
        const label = `יום ${DAY_NAMES[i]}: ${d.practised ? (d.recordings > 1 ? `${d.recordings} הקלטות` : 'הקלטה אחת') : future ? 'עוד לא הגיע' : 'בלי הקלטה'}`
        return (
          <li key={d.date} className={`${d.practised ? 'is-on' : ''} ${d.date === today ? 'is-today' : ''} ${future ? 'is-future' : ''}`}
            aria-label={label} title={label}>
            <span aria-hidden="true">{LETTERS[i]}</span>
          </li>
        )
      })}
    </ol>
  )
}
