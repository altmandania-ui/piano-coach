import type { Analysis } from '../../api/client'
import BarMap from './BarMap'

const KIND_LABEL: Record<string, string> = {
  missed_or_wrong_note: 'תווים',
  bar_mismatch: 'תווים',
  hesitation: 'האטה',
  rushing: 'מהירות',
}

export default function AnalysisView({ analysis, onDrill }: { analysis: Analysis; onDrill?: () => void }) {
  const hasScore = analysis.accuracy_percent !== null
  return (
    <div className="analysis">
      <p className="analysis-summary">{analysis.summary}</p>

      {hasScore && (
        <dl className="stats">
          <div>
            <dt>תווים נכונים</dt>
            <dd>{Math.round(analysis.accuracy_percent!)}%</dd>
          </div>
          {analysis.tempo_percent !== null && (
            <div>
              <dt>מהקצב הכתוב</dt>
              <dd>{Math.round(analysis.tempo_percent)}%</dd>
            </div>
          )}
          <div>
            <dt>אורך ההקלטה</dt>
            <dd>{Math.round(analysis.duration_seconds)} שנ׳</dd>
          </div>
        </dl>
      )}

      {analysis.bar_count ? <BarMap barCount={analysis.bar_count} mistakes={analysis.mistakes} /> : null}

      {analysis.mistakes.length > 0 && (
        <ul className="mistakes">
          {analysis.mistakes.map((m, i) => (
            <li key={i}>
              <span className="bar-tag">{m.bar ? `תיבה ${m.bar}` : 'כללי'}</span>
              <span className="mistake-kind">{KIND_LABEL[m.kind] ?? m.kind}</span>
              <span className="mistake-detail">{m.detail}</span>
            </li>
          ))}
        </ul>
      )}

      {onDrill && (
        <button className="btn drill-btn" onClick={onDrill}>
          תרגול ממוקד ל{analysis.problem_bars.length === 1 ? 'תיבה' : 'תיבות'} האלה
        </button>
      )}

      {analysis.practice_suggestions.length > 0 && (
        <div className="tips">
          <h4>מה לתרגל</h4>
          <ul>
            {analysis.practice_suggestions.map((t, i) => <li key={i}>{t}</li>)}
          </ul>
        </div>
      )}
    </div>
  )
}
