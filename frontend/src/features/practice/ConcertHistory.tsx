import { useEffect, useState } from 'react'
import { api, parseAnalysis, type PracticeSession } from '../../api/client'

/** Earlier run-throughs of this piece, oldest to newest, so the student sees the readiness climb. */
export default function ConcertHistory({ studentId, assignmentId }: { studentId: number; assignmentId: number }) {
  const [runs, setRuns] = useState<PracticeSession[]>([])

  useEffect(() => {
    api.listSessions(studentId)
      .then((all) => setRuns(all.filter((s) => s.mode === 'concert' && s.assignment_id === assignmentId).reverse()))
      .catch(() => setRuns([]))
  }, [studentId, assignmentId])

  const scored = runs
    .map((s) => ({ s, r: parseAnalysis(s)?.concert }))
    .filter((x): x is { s: PracticeSession; r: NonNullable<typeof x.r> } => !!x.r && x.r.level !== 'no_score')
  if (scored.length === 0) return null

  const best = Math.max(...scored.map((x) => x.r.score))
  return (
    <section className="panel concert-history" aria-labelledby="ch-title">
      <h3 id="ch-title">ריצות הופעה של היצירה</h3>
      <p className="muted">{scored.length === 1 ? 'ריצה אחת' : `${scored.length} ריצות`}, השיא: {best}</p>
      <ol className="concert-runs">
        {scored.slice(-8).map(({ s, r }) => (
          <li key={s.id} className={`is-${r.level}`}>
            <span className="run-bar" style={{ blockSize: `${Math.max(6, r.score)}%` }} aria-hidden="true" />
            <span className="run-score">{r.score}</span>
            <time className="run-date">{new Date(s.created_at).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}</time>
          </li>
        ))}
      </ol>
    </section>
  )
}
