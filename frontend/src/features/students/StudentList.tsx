import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, type Student } from '../../api/client'
import { lessonRecordingApi, type StudentNeeds } from '../../api/lessonRecording'
import StudentForm from './StudentForm'

/** An Israeli number like 050-1234567 as WhatsApp wants it: 972501234567. */
function whatsappNumber(phone: string | null): string | null {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (!digits) return null
  return digits.startsWith('0') ? `972${digits.slice(1)}` : digits
}

function inviteText(s: Student): string {
  const hello = s.parent_name ? `שלום ${s.parent_name},` : 'שלום,'
  return `${hello} ${s.name} רשום/ה עכשיו באפליקציית השיעורים.\n`
    + `להרשמה: ${window.location.origin}/register\nקוד המשפחה: ${s.family_code}\n`
    + 'עם אותו קוד נרשמים גם התלמיד/ה וגם ההורים.'
}

function Welcome({ student, onDone }: { student: Student; onDone: () => void }) {
  const [copied, setCopied] = useState(false)
  const phone = whatsappNumber(student.parent_phone)

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteText(student))
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="panel welcome" aria-live="polite">
      <h3>{student.name} נוסף/ה</h3>
      <p className="muted">שלחו למשפחה את הקוד. איתו התלמיד/ה וההורים פותחים חשבון.</p>
      <p className="welcome-code" dir="ltr">{student.family_code}</p>
      <div className="form-actions">
        {phone && (
          <a className="btn primary" href={`https://wa.me/${phone}?text=${encodeURIComponent(inviteText(student))}`} target="_blank" rel="noreferrer">
            שליחה בוואטסאפ
          </a>
        )}
        <button type="button" className="btn" onClick={copy}>{copied ? 'ההודעה הועתקה' : 'העתקת ההודעה'}</button>
        <Link className="btn" to={`/students/${student.id}`}>לדף התלמיד/ה</Link>
        <button type="button" className="btn" onClick={onDone}>סיום</button>
      </div>
    </section>
  )
}

export default function StudentList() {
  const [students, setStudents] = useState<Student[]>([])
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState<Student | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [needs, setNeeds] = useState<Record<number, StudentNeeds>>({})
  const [rank, setRank] = useState<Record<number, number>>({})
  const [byNeed, setByNeed] = useState(true)

  useEffect(() => {
    api.listStudents().then(setStudents).catch((e) => setError(e.message))
    lessonRecordingApi.classNeeds()
      .then((rows) => {
        setNeeds(Object.fromEntries(rows.map((r) => [r.student_id, r])))
        setRank(Object.fromEntries(rows.map((r, i) => [r.student_id, i]))) // the server ranks by urgency
      })
      .catch(() => setNeeds({}))
  }, [])

  const ordered = byNeed
    ? [...students].sort((a, b) => (rank[a.id] ?? Infinity) - (rank[b.id] ?? Infinity))
    : students

  return (
    <div className="page narrow-page">
      <div className="page-head">
        <h1>התלמידים שלי</h1>
        {!adding && !added && <button className="btn primary" onClick={() => setAdding(true)}>תלמיד/ה חדש/ה</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {adding && (
        <section className="panel">
          <h3>הוספת תלמיד/ה</h3>
          <StudentForm
            submitLabel="הוספה וקבלת קוד"
            onCancel={() => setAdding(false)}
            onSubmit={async (details) => {
              const s = await api.createStudent(details)
              setStudents((prev) => [...prev, s].sort((a, b) => a.name.localeCompare(b.name, 'he')))
              setAdding(false)
              setAdded(s)
            }}
          />
        </section>
      )}
      {added && <Welcome student={added} onDone={() => setAdded(null)} />}

      {students.length === 0 && !adding && (
        <p className="muted">עוד אין תלמידים. הוסיפו תלמיד/ה, וקבלו קוד משפחה לשלוח להם.</p>
      )}
      {students.length > 1 && (
        <div className="roster-sort" role="group" aria-label="סדר הרשימה">
          <span>סידור:</span>
          <div className="mode-switch light">
            <button type="button" aria-pressed={byNeed} onClick={() => setByNeed(true)}>מי צריך תשומת לב</button>
            <button type="button" aria-pressed={!byNeed} onClick={() => setByNeed(false)}>לפי שם</button>
          </div>
        </div>
      )}
      <ul className="roster-list">
        {ordered.map((s) => (
          <li key={s.id}>
            <Link to={`/students/${s.id}`}>
              <span className="avatar" aria-hidden="true">{s.name.trim().charAt(0)}</span>
              <span className="roster-name">
                {s.name}
                {needs[s.id]?.needs[0]
                  ? <small className={`roster-need sev-${needs[s.id].needs[0].severity}`}>{needs[s.id].needs[0].text}</small>
                  : s.level && <small className="roster-level">{s.level}</small>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
