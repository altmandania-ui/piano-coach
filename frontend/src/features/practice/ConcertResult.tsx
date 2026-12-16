import type { Readiness } from '../../api/client'

/** How ready a concert run-through was for the stage: one score, four checks, one next step. */
export default function ConcertResult({ readiness, compact }: { readiness: Readiness; compact?: boolean }) {
  const scored = readiness.level !== 'no_score' && readiness.checks.length > 0
  return (
    <div className={`concert-result is-${readiness.level}`}>
      <div className="concert-verdict">
        {scored && (
          <p className="concert-score" aria-label={`מוכנות לבמה: ${readiness.score} מתוך 100`}>
            <strong>{readiness.score}</strong>
            <span aria-hidden="true">מתוך 100</span>
          </p>
        )}
        <p className="concert-headline">{readiness.headline}</p>
      </div>
      {scored && (
        <ul className="concert-checks">
          {readiness.checks.map((c) => (
            <li key={c.key} className={c.ok ? 'ok' : 'miss'}>
              <span className="concert-mark" aria-hidden="true">{c.ok ? '✓' : '!'}</span>
              <span>
                <strong>{c.label}</strong>
                {!compact && <small>{c.detail}</small>}
              </span>
              <span className="visually-hidden">{c.ok ? 'עבר' : 'צריך עבודה'}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="concert-next"><strong>הצעד הבא: </strong>{readiness.next_step}</p>
    </div>
  )
}
