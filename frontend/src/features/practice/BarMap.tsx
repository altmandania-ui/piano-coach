import type { Mistake } from '../../api/client'

type Props = { barCount: number; mistakes: Mistake[] }

const NOTE_KINDS = new Set(['missed_or_wrong_note', 'bar_mismatch'])
const TIMING_KINDS = new Set(['hesitation', 'rushing'])

/** A strip of numbered bars drawn like a staff. Bars with note problems are circled in red pencil,
 *  bars with timing problems get a wavy pencil line underneath, the way a teacher marks a score. */
export default function BarMap({ barCount, mistakes }: Props) {
  const noteBars = new Set(mistakes.filter((m) => NOTE_KINDS.has(m.kind)).map((m) => m.bar))
  const timingBars = new Set(mistakes.filter((m) => TIMING_KINDS.has(m.kind)).map((m) => m.bar))
  const bars = Array.from({ length: barCount }, (_, i) => i + 1)
  const describe = (b: number) =>
    [noteBars.has(b) && 'בעיה בתווים', timingBars.has(b) && 'בעיה בקצב'].filter(Boolean).join(' וגם ') || 'תקין'

  return (
    <figure className="barmap">
      {/* Music is read left to right, even in a Hebrew interface. */}
      <ol className="barmap-staff" dir="ltr" aria-label="מפת התיבות">
        {bars.map((b) => (
          <li key={b} className="barmap-bar" aria-label={`תיבה ${b}: ${describe(b)}`}>
            <span className="barmap-num">{b}</span>
            {noteBars.has(b) && (
              <svg className="pencil-circle" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true">
                <path d="M52 6 C80 4 96 16 94 31 C92 48 70 56 46 55 C20 54 5 44 6 29 C7 15 26 5 58 8" />
              </svg>
            )}
            {timingBars.has(b) && (
              <svg className="pencil-wave" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
                <path d="M4 7 Q 14 1 24 7 T 44 7 T 64 7 T 84 7 T 98 6" />
              </svg>
            )}
          </li>
        ))}
      </ol>
      {(noteBars.size > 0 || timingBars.size > 0) && (
        <figcaption className="barmap-legend">
          {noteBars.size > 0 && <span><i className="legend-circle" aria-hidden="true" /> תווים שלא נשמעו נכון</span>}
          {timingBars.size > 0 && <span><i className="legend-wave" aria-hidden="true" /> האטה, עצירה או מהירות יתר</span>}
        </figcaption>
      )}
    </figure>
  )
}
