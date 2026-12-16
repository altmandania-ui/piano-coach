import { useEffect, useState } from 'react'
import chevron from '../../assets/pipo-ui/chevron.svg'
import { isoDay, moodApi, moodLabel, MOODS, type Mood, type MoodDay } from '../../api/moods'

/** Each face's line drawing, on a 40×40 tile. Ink lines on a Pipo colour, drawn for this app. */
const FACES: Record<Mood, React.ReactNode> = {
  great: (<>
    <path d="M10.5 17.5q3.5-4 7 0M22.5 17.5q3.5-4 7 0" />
    <path d="M12 23.5q8 9 16 0" />
  </>),
  happy: (<>
    <circle className="is-fill" cx={15} cy={16.5} r={2.3} />
    <circle className="is-fill" cx={25} cy={16.5} r={2.3} />
    <path className="is-fill" d="M13 22.5h14q0 7.5-7 7.5t-7-7.5z" />
  </>),
  tired: (<>
    <path d="M10.5 17q3.5 3.5 7 0M22.5 17q3.5 3.5 7 0" />
    <circle cx={20} cy={27} r={2.4} />
  </>),
  confused: (<>
    <circle className="is-white" cx={14.5} cy={16.5} r={4.2} />
    <circle className="is-fill" cx={15.5} cy={17} r={1.9} />
    <circle className="is-fill" cx={26} cy={17} r={1.9} />
    <path d="M12.5 27.5q2.5-3 5 0t5 0t5 0" />
  </>),
  hard: (<>
    <path d="M10.5 12.5l6 2.5M29.5 12.5l-6 2.5" />
    <circle className="is-fill" cx={15} cy={18.5} r={2} />
    <circle className="is-fill" cx={25} cy={18.5} r={2} />
    <path d="M14 29q6-6 12 0" />
  </>),
}

/** One face on its coloured tile. No mood: a grey tile with a dash (a day nobody marked). */
export function MoodFace({ mood, size = 40, title }: { mood: Mood | null; size?: number; title?: string }) {
  return (
    <svg className={`pipo-face is-${mood ?? 'none'}`} width={size} height={size} viewBox="0 0 40 40"
      role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <rect className="pipo-face-tile" width={40} height={40} rx={11} />
      {mood ? FACES[mood] : <path d="M15 20h10" />}
    </svg>
  )
}

/**
 * "How was practising today?": five faces, after the child practised. The choice is saved at once and can be
 * changed; the family and the teacher see it in the calendar.
 */
export function MoodPicker({ studentId }: { studentId: number | null }) {
  const [today] = useState(() => isoDay(new Date()))
  const [mood, setMood] = useState<Mood | null>(null)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (studentId) moodApi.list(studentId, today, today).then((d) => setMood(d[0]?.mood ?? null)).catch(() => undefined)
  }, [studentId, today])

  async function pick(next: Mood) {
    if (!studentId) return
    const previous = mood
    setMood(next)
    setError(false)
    try {
      await moodApi.set(studentId, today, next)
      setSaved(true)
    } catch {
      setMood(previous)
      setError(true)
    }
  }

  return (
    <section className="pipo-mood" aria-labelledby="mood-title">
      <h2 id="mood-title">איך היה לך לתרגל היום?</h2>
      <div className="pipo-mood-faces" role="radiogroup" aria-labelledby="mood-title">
        {MOODS.map((m) => (
          <button key={m.mood} type="button" role="radio" aria-checked={mood === m.mood} onClick={() => pick(m.mood)}>
            <MoodFace mood={m.mood} size={52} />
            <span>{m.label}</span>
          </button>
        ))}
      </div>
      <p className="pipo-mood-note" role="status">
        {error ? 'לא הצלחנו לשמור. נסו שוב.' : saved && mood ? `נשמר: ${moodLabel(mood)}. ההורים יראו את זה בלוח.` : ' '}
      </p>
    </section>
  )
}

const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

/** A month of faces, Sunday first, like a wall calendar. Days without a face are grey; days ahead stay empty. */
export function MoodCalendar({ studentId, name }: { studentId: number; name: string }) {
  const [now] = useState(() => new Date())
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const [days, setDays] = useState<MoodDay[] | null>(null)
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  const start = isoDay(month)
  const end = isoDay(last)

  useEffect(() => {
    moodApi.list(studentId, start, end).then(setDays).catch(() => setDays([]))
  }, [studentId, start, end])

  const today = isoDay(now)
  const byDay = new Map((days ?? []).map((d) => [d.day, d.mood]))
  const cells: (string | null)[] = [...Array(month.getDay()).fill(null)]
  for (let i = 1; i <= last.getDate(); i++) cells.push(isoDay(new Date(month.getFullYear(), month.getMonth(), i)))
  const thisMonth = start === isoDay(new Date(now.getFullYear(), now.getMonth(), 1))
  const counts = MOODS.map((m) => ({ ...m, n: (days ?? []).filter((d) => d.mood === m.mood).length })).filter((m) => m.n > 0)
  const shift = (by: number) => { setDays(null); setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1)) }

  return (
    <section className="pipo-moods" aria-labelledby="moods-title">
      <div className="pipo-moods-head">
        <button type="button" className="pipo-back pipo-moods-nav" onClick={() => shift(-1)} aria-label="החודש הקודם">
          <img src={chevron} width={24} height={24} alt="" />
        </button>
        <div>
          <h3 id="moods-title">איך הרגיש התרגול</h3>
          <p>{month.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}</p>
        </div>
        <button type="button" className="pipo-back is-forward pipo-moods-nav" onClick={() => shift(1)} disabled={thisMonth} aria-label="החודש הבא">
          <img src={chevron} width={24} height={24} alt="" />
        </button>
      </div>
      <ol className="pipo-moods-grid">
        {WEEKDAYS.map((w) => <li key={w} className="is-weekday" aria-hidden="true">{w}</li>)}
        {cells.map((day, i) => {
          if (!day) return <li key={`blank-${i}`} aria-hidden="true" />
          const mood = byDay.get(day) ?? null
          const ahead = day > today
          const date = Number(day.slice(8))
          return (
            <li key={day} className={`${ahead ? 'is-ahead' : ''}${day === today ? ' is-today' : ''}`}>
              {ahead ? <span className="pipo-moods-date">{date}</span> : (
                <MoodFace mood={mood} title={`${date} בחודש: ${mood ? moodLabel(mood) : 'לא סומן'}`} />
              )}
            </li>
          )
        })}
      </ol>
      {days && (counts.length ? (
        <ul className="pipo-moods-legend">
          {counts.map((m) => <li key={m.mood}><MoodFace mood={m.mood} size={22} />{m.label} <b>{m.n}</b></li>)}
        </ul>
      ) : <p className="pipo-empty">עוד אין פרצופים בחודש הזה. אחרי התרגול {name} בוחר/ת איך היה.</p>)}
    </section>
  )
}
