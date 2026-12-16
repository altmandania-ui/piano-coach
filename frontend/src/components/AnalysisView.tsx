import type { Analysis } from '../api'

const KIND_LABEL: Record<string, string> = {
  missed_or_wrong_note: 'Notes',
  bar_mismatch: 'Notes',
  hesitation: 'Hesitation',
  rushing: 'Rushing',
}

export default function AnalysisView({ analysis }: { analysis: Analysis }) {
  return (
    <div className="analysis">
      <p>{analysis.summary}</p>
      {(analysis.accuracy_percent !== null || analysis.tempo_percent !== null) && (
        <div className="stats">
          {analysis.accuracy_percent !== null && (
            <div><strong>{Math.round(analysis.accuracy_percent)}%</strong><span>notes</span></div>
          )}
          {analysis.tempo_percent !== null && (
            <div><strong>{Math.round(analysis.tempo_percent)}%</strong><span>tempo</span></div>
          )}
          <div><strong>{analysis.duration_seconds}s</strong><span>length</span></div>
        </div>
      )}
      {analysis.mistakes.length > 0 && (
        <table className="mistakes">
          <thead><tr><th>Bar</th><th>Type</th><th>Detail</th></tr></thead>
          <tbody>
            {analysis.mistakes.map((m, i) => (
              <tr key={i}><td>{m.bar ?? '–'}</td><td>{KIND_LABEL[m.kind] ?? m.kind}</td><td>{m.detail}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {analysis.practice_suggestions.length > 0 && (
        <>
          <h4>What to practise</h4>
          <ul>{analysis.practice_suggestions.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </>
      )}
    </div>
  )
}
