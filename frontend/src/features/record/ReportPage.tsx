import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { reportApi, type PracticeReport } from '../../api/report'
import { clock } from './clock'
import { BarTempo, Feedback, Metric, PipoCard, RecButton, RecHeader } from './parts'

const lessonLine = (iso: string) => {
  const d = new Date(iso)
  const day = d.toLocaleDateString('he-IL', { weekday: 'long' })
  const time = d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
  return `השיעור הבא ב${day} בשעה ${time}`
}

/** Figma "Pipo Record" 6 and 7: the report for the parent, and the bar-by-bar one for the teacher. */
export default function ReportPage() {
  const { id, audience } = useParams()
  const navigate = useNavigate()
  const [r, setR] = useState<PracticeReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    reportApi.get(Number(id)).then(setR).catch((e) => setError(e.message))
  }, [id])

  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/'))
  const forTeacher = audience === 'teacher'
  if (!r) {
    return <div className="record-flow"><RecHeader title={forTeacher ? 'דוח למורה' : 'דוח להורה'} onBack={back} />
      {error ? <p className="error" role="alert">{error}</p> : <p className="muted">טוען…</p>}</div>
  }
  const first = r.student_name.split(' ')[0]
  const detail = [r.bars_label, r.partial ? 'חלק מהקטע' : null].filter(Boolean).join('  ·  ') || null

  return (
    <div className="record-flow">
      <RecHeader title={forTeacher ? 'דוח למורה' : 'דוח להורה'} onBack={back} />
      <PipoCard tone={forTeacher ? 'lilac' : 'mint'} eyebrow={`התרגול של ${first}`} title={r.piece_title} line={detail} />
      {forTeacher ? (
        <>
          <div className="rec-metrics">
            <Metric label="קצב ממוצע" value={r.avg_bpm ? `${Math.round(r.avg_bpm)} BPM` : '—'} />
            <Metric tone="butter" label="קצב היעד" value={r.target_bpm ? `${Math.round(r.target_bpm)} BPM` : '—'} />
          </div>
          {r.bar_bpm.length > 0 && <BarTempo bpm={r.bar_bpm} slow={r.slow_bars} />}
          <Feedback tone="lilac" title="לשיעור הבא">{r.teacher_next_lesson}</Feedback>
        </>
      ) : (
        <>
          <div className="rec-metrics">
            <Metric label="זמן נגינה" value={clock(r.duration_seconds ?? 0)} />
            <Metric tone="butter" label="תיבות שנוגנו" value={r.bar_count ? `${r.bars_played ?? '—'} / ${r.bar_count}` : '—'} />
          </div>
          <Feedback title={`מה ${first} הצליח/ה לנגן?`}>{r.parent_succeeded}</Feedback>
          <Feedback tone="cream" title="איך אפשר לעזור בבית?">{r.parent_help}</Feedback>
        </>
      )}
      {r.next_lesson_at && <p className="rec-foot">{lessonLine(r.next_lesson_at)}</p>}
      <RecButton onClick={back}>חזרה</RecButton>
    </div>
  )
}
