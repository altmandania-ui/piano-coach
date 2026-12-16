import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, type Student } from '../api'
import StudentForm from '../components/StudentForm'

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

  useEffect(() => {
    api.listStudents().then(setStudents).catch((e) => setError(e.message))
  }, [])

  return (
    <div className="page narrow-page">
      <div className="page-head">
        <h2>התלמידים שלי</h2>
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
      <ul className="roster-list">
        {students.map((s) => (
          <li key={s.id}>
            <Link to={`/students/${s.id}`}>
              <span className="avatar" aria-hidden="true">{s.name.trim().charAt(0)}</span>
              <span className="roster-name">
                {s.name}
                {s.level && <small className="roster-level">{s.level}</small>}
              </span>
              <span className="roster-code" dir="ltr">{s.family_code}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="muted small">ליד כל שם מופיע קוד המשפחה. התלמיד/ה וההורים נרשמים איתו.</p>
    </div>
  )
}
