import type { Mood } from '../../api/moods'
import { moodLabel } from '../../api/moods'
import { MoodFace } from './Mood'

const DAY_LETTER = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

export type GoalDay = { date: string; practised: boolean; mood?: Mood | null }

/** "Pipo / Weekly goal": the week's days, the practised ones filled, and "3 / 4" against the goal. */
export function WeeklyGoal({ days, goal }: { days: GoalDay[]; goal: number }) {
  const done = days.filter((d) => d.practised).length
  return (
    <section className="pipo-goal" aria-label={`ימי תרגול השבוע: ${done} מתוך ${goal}`}>
      <div className="pipo-goal-head">
        <h3>ימי תרגול השבוע</h3>
        <strong dir="ltr">{done} / {goal}</strong>
      </div>
      <ol className="pipo-goal-days">
        {days.map((d) => {
          const date = new Date(`${d.date}T12:00:00`)
          return (
            <li key={d.date} className={d.practised ? 'is-done' : ''}>
              <span>{DAY_LETTER[date.getDay()]}</span>
              {d.mood ? <MoodFace mood={d.mood} /> : <b>{date.getDate()}</b>}
              <span className="visually-hidden">{d.practised ? 'תרגל' : 'לא תרגל'}{d.mood ? `, ${moodLabel(d.mood)}` : ''}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export type TempoPoint = { label: string; bpm: number }

const PX_PER_BPM = 1.7 // Figma: 60 BPM is 102px tall

/** "Pipo / Tempo history": one bar per recording (the latest in mint) against a dashed target line. */
export function TempoHistory({ points, target, detail }: { points: TempoPoint[]; target?: number | null; detail?: string }) {
  const top = Math.max(target ?? 0, ...points.map((p) => p.bpm))
  return (
    <section className="pipo-tempo">
      <div className="pipo-tempo-head">
        <h3>קצב הנגינה</h3>
        {target ? <span className="pipo-pill tone-soft">יעד {target} BPM</span> : null}
      </div>
      {detail && <p className="pipo-tempo-detail">{detail}</p>}
      {points.length === 0 ? <p className="pipo-empty">עוד אין הקלטות עם קצב.</p> : (
        <div className="pipo-tempo-plot" dir="ltr" style={{ blockSize: top * PX_PER_BPM + 8 }}>
          {target ? <span className="pipo-target" style={{ insetBlockEnd: target * PX_PER_BPM }} aria-hidden="true" /> : null}
          {points.map((p, i) => (
            <figure key={`${p.label}-${i}`} className={i === points.length - 1 ? 'is-latest' : ''}>
              <span className="pipo-tempo-bar" style={{ blockSize: p.bpm * PX_PER_BPM }}><b>{p.bpm}</b></span>
              <figcaption>{p.label}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  )
}

/** "Tempo per measure": BPM for each bar; bars below the target are yellow. */
export function TempoPerBar({ bars, target, firstBar = 1 }: { bars: number[]; target?: number | null; firstBar?: number }) {
  const top = Math.max(...bars, target ?? 0)
  // 0 means the analysis could not time that bar.
  const slow = (bpm: number) => bpm > 0 && (target ? bpm < target * 0.85 : bpm < top * 0.85)
  return (
    <section className="pipo-bars">
      <div className="pipo-bars-head">
        <h3>קצב לפי תיבה</h3>
        <span>BPM</span>
      </div>
      <div className="pipo-bars-plot" dir="ltr">
        {bars.map((bpm, i) => (
          <figure key={i} className={slow(bpm) ? 'is-slow' : ''}>
            <b>{bpm > 0 ? bpm : '—'}</b>
            <span style={{ blockSize: Math.max(8, Math.round(bpm * 60 / Math.max(top, 1))) }} />
            <figcaption dir="rtl">תיבה {firstBar + i}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}
