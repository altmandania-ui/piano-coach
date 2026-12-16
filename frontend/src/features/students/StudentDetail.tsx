import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api, type Student } from '../../api/client'
import NeedsCard from './NeedsCard'
import WeekCard from './WeekCard'
import { useAuth } from '../auth/useAuth'
import StudentForm from './StudentForm'
import HomeworkTab from './tabs/HomeworkTab'
import LessonsTab from './tabs/LessonsTab'
import PiecesSection from './tabs/PiecesSection'
import ProgramTab from './tabs/ProgramTab'
import RecordingsTab from './tabs/RecordingsTab'

type Tab = 'lessons' | 'homework' | 'program' | 'recordings'
const TABS: { id: Tab; label: string }[] = [
  { id: 'lessons', label: 'שיעורים' },
  { id: 'homework', label: 'שיעורי בית' },
  { id: 'program', label: 'תוכנית' },
  { id: 'recordings', label: 'הקלטות' },
]

type Props = { studentId: number; canEdit: boolean; backTo?: string; showCode?: boolean; initialTab?: Tab }

/** Everything about one student. The teacher can edit; the student and parents read. */
export default function StudentDetail({ studentId, canEdit, backTo, showCode, initialTab = 'lessons' }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const own = useAuth().user?.role === 'student'
  const [student, setStudent] = useState<Student | null>(null)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    api.getStudent(studentId).then(setStudent).catch((e) => setError(e.message))
  }, [studentId])

  // Arrow keys move between tabs (WAI-ARIA tabs pattern). In RTL, "next" is to the left.
  function onTabKey(e: React.KeyboardEvent, i: number) {
    const step = { ArrowLeft: 1, ArrowRight: -1, Home: -i, End: TABS.length - 1 - i }[e.key]
    if (step === undefined) return
    e.preventDefault()
    const next = (i + step + TABS.length) % TABS.length
    setTab(TABS[next].id)
    tabRefs.current[next]?.focus()
  }

  return (
    <div className="page detail">
      {backTo && <Link className="back" to={backTo}>חזרה לרשימה</Link>}
      {error && <p className="error" role="alert">{error}</p>}
      {student && (
        <div className="student-head">
          <h1 className="student-name">{student.name}</h1>
          {(student.level || student.age) && (
            <p className="muted">{[student.level, student.age ? `גיל ${student.age}` : null].filter(Boolean).join(', ')}</p>
          )}
        </div>
      )}

      {!canEdit && student && <WeekCard studentId={studentId} name={student.name} own={own} />}

      {canEdit && (
        <NeedsCard studentId={studentId} onOpenTab={(t) => TABS.some((x) => x.id === t) && setTab(t as Tab)} />
      )}

      {student && canEdit && (
        <details className="panel student-details" open={editing || undefined}>
          <summary>פרטים וקוד משפחה</summary>
          {editing ? (
            <StudentForm
              initial={student}
              submitLabel="שמירה"
              onCancel={() => setEditing(false)}
              onSubmit={async (details) => {
                setStudent(await api.updateStudent(studentId, details))
                setEditing(false)
              }}
            />
          ) : (
            <>
              <dl className="details-list">
                {showCode && <><dt>קוד משפחה</dt><dd><strong dir="ltr" className="code-chip">{student.family_code}</strong></dd></>}
                <dt>הורה</dt><dd>{student.parent_name ?? '—'}</dd>
                <dt>טלפון</dt><dd dir="ltr">{student.parent_phone ? <a href={`tel:${student.parent_phone}`}>{student.parent_phone}</a> : '—'}</dd>
                {student.notes && <><dt>הערות</dt><dd className="details-notes">{student.notes}</dd></>}
              </dl>
              <button className="btn" onClick={() => setEditing(true)}>עריכת פרטים</button>
            </>
          )}
        </details>
      )}

      <div className="tabs-strip" role="tablist" aria-label="מידע על התלמיד/ה">
        {TABS.map((t, i) => (
          <button key={t.id} id={`tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1} ref={(el) => { tabRefs.current[i] = el }}
            onClick={() => setTab(t.id)} onKeyDown={(e) => onTabKey(e, i)}>
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'lessons' && <LessonsTab studentId={studentId} canEdit={canEdit} />}
        {tab === 'homework' && <HomeworkTab studentId={studentId} canEdit={canEdit} canTick />}
        {tab === 'program' && (
          <div className="tab-body">
            <PiecesSection studentId={studentId} canEdit={canEdit} />
            <ProgramTab studentId={studentId} canEdit={canEdit} />
          </div>
        )}
        {tab === 'recordings' && <RecordingsTab studentId={studentId} canEdit={canEdit} />}
      </div>
    </div>
  )
}
