import { useEffect, useState } from 'react'
import { lessonRecordingApi, type StudentNeeds } from '../../api/lessonRecording'
import Pipo from '../../ui/Pipo'

const LABEL = { high: 'דחוף', medium: 'לטפל', low: 'לשים לב' } as const

/** "What they need": everything the app knows about this student that needs the teacher, most urgent first. */
export default function NeedsCard({ studentId, onOpenTab }: { studentId: number; onOpenTab: (tab: string) => void }) {
  const [data, setData] = useState<StudentNeeds | null>(null)
  const [all, setAll] = useState(false)

  useEffect(() => {
    lessonRecordingApi.studentNeeds(studentId).then(setData).catch(() => setData(null))
  }, [studentId])

  if (!data) return null
  if (data.needs.length === 0) {
    return (
      <section className="panel needs-card is-clear" aria-label="מה צריך">
        <Pipo mood="cheer" size={48} />
        <p><strong>הכול במסלול.</strong> מתרגל/ת, אין תיבות שחוזרות ואין שיעורי בית תקועים.</p>
      </section>
    )
  }
  const shown = all ? data.needs : data.needs.slice(0, 3)
  return (
    <section className="panel needs-card" aria-labelledby="needs-title">
      <h2 id="needs-title">מה צריך עכשיו</h2>
      <ul>
        {shown.map((n, i) => (
          <li key={i} className={`sev-${n.severity}`}>
            <span className="sev-tag">{LABEL[n.severity]}</span>
            {n.tab
              ? <button type="button" className="need-link" onClick={() => onOpenTab(n.tab!)}>{n.text}</button>
              : <span>{n.text}</span>}
          </li>
        ))}
      </ul>
      {data.needs.length > 3 && (
        <button type="button" className="link-btn" onClick={() => setAll(!all)}>{all ? 'פחות' : `עוד ${data.needs.length - 3}`}</button>
      )}
    </section>
  )
}
