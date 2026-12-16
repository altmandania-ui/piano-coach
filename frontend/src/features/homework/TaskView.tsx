import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { api, type Assignment, type HomeworkTask, type PracticeSession, type Student } from '../../api/client'
import { useAuth } from '../auth/useAuth'
import { Feedback, FieldCard, HomeworkCard, InfoCard, Instruction, RowCard, TeacherMessage } from '../../ui/pipo/Cards'
import { PipoButton, ScreenHeader } from '../../ui/pipo/Controls'
import { andToPerson, dayAndDate, dueLong, dueShort, firstName, taskLine, when } from '../../ui/pipo/format'
import { useTeacherName } from '../../ui/pipo/useTeacherName'

/**
 * One home task, as the family or the student sees it.
 * Family: Figma "Parent • 2 / משימה מילנה" (/children/:id/tasks/:taskId).
 * Student: "Student • משימה מילנה" (/practice/tasks/:taskId).
 * The teacher opens either one from the "sent" screen (/students/:id/tasks/:taskId?view=student|family).
 */
export default function TaskView() {
  const { id, taskId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const teacher = useTeacherName()
  const studentId = id ? Number(id) : user?.students[0]?.id ?? null
  const view = user?.role === 'student' ? 'student' : user?.role === 'parent' ? 'family' : (params.get('view') ?? 'student')

  const [student, setStudent] = useState<Student | null>(null)
  const [task, setTask] = useState<HomeworkTask | null>(null)
  const [piece, setPiece] = useState<Assignment | null>(null)
  const [reports, setReports] = useState<PracticeSession[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!studentId) return
    api.getStudent(studentId).then(setStudent).catch(() => undefined)
    api.listHomework(studentId).then((all) => {
      const t = all.find((h) => h.id === Number(taskId))
      if (!t) { setError('המשימה לא נמצאה'); return }
      setTask(t)
      if (t.assignment_id) api.listAssignments(studentId).then((a) => setPiece(a.find((x) => x.id === t.assignment_id) ?? null)).catch(() => undefined)
    }).catch((e) => setError(e.message))
    api.listSessions(studentId).then((s) => setReports(s.filter((x) => x.homework_id === Number(taskId)))).catch(() => undefined)
  }, [studentId, taskId])

  const name = firstName(student?.name) || 'התלמיד/ה'
  if (error) return <div className="pipo-screen"><ScreenHeader title="משימה" back /><p className="error" role="alert">{error}</p></div>
  if (!task) return <div className="pipo-screen"><ScreenHeader title="משימה" back /><p className="pipo-empty" aria-busy="true">טוען…</p></div>

  const title = piece?.piece_title ?? task.title
  const line = taskLine(task)

  if (view === 'family') {
    const latest = reports[0]
    return (
      <div className="pipo-screen">
        <ScreenHeader title={`המשימה של ${name}`} back />
        <HomeworkCard title={title} due={task.due_at ? dueShort(task.due_at) : undefined} line={line} directions={task.directions ?? undefined} />
        {task.tempo_bpm && <FieldCard label="קצב מבוקש" value={`${task.tempo_bpm} פעימות בדקה`} />}
        {task.due_at && <FieldCard label="עד השיעור הבא" value={dueLong(task.due_at)} />}
        <Feedback tone="note" title="איך לעזור בבית?">
          <p>הניחו את התווים ליד הפסנתר. ספרו יחד עד ארבע לפני ש{name} מתחיל/ה לנגן, ותנו לנסות לבד.</p>
        </Feedback>
        {latest
          ? <RowCard title="ההקלטה האחרונה" detail={when(latest.created_at)} end="לדוח" to={`/report/${latest.id}?view=family`} />
          : <p className="pipo-note">לאחר ש{name} יקליט/תקליט את הנגינה, יופיע כאן דוח חדש.</p>}
        <div className="pipo-actions">
          {user?.role === 'teacher'
            ? <PipoButton onClick={() => navigate(-1)}>חזרה</PipoButton>
            : <PipoButton to={`/children/${studentId}/week`}>למעקב השבועי</PipoButton>}
        </div>
      </div>
    )
  }

  const record = `/practice/record?homework=${task.id}${task.assignment_id ? `&assignment=${task.assignment_id}` : ''}`
  return (
    <div className="pipo-screen">
      <ScreenHeader title={`משימה חדשה מ${teacher}`} back={user?.role !== 'student'} backTo={user?.role === 'student' ? '/practice' : undefined} />
      <TeacherMessage tone="lilac" pose="guide" eyebrow={task.due_at ? dayAndDate(task.due_at) : undefined} title={title} line={line} />
      {task.directions && <Feedback tone="note" title="מה לנגן?"><p>{task.directions}</p></Feedback>}
      <ol className="pipo-steps">
        <Instruction n={1} title="פתח את דף התווים" detail={task.bar_from ? `התחל בתיבה ${task.bar_from}` : 'הנח את הדף על הפסנתר'} />
        <Instruction n={2} title="הנח את הטלפון ליד הפסנתר" detail="התחל להקליט כשאתה מוכן" />
      </ol>
      <InfoCard title="מי יקבל את הסיכום?">
        <p>בסיום יישלח דוח להורה {andToPerson(teacher)}.</p>
      </InfoCard>
      <div className="pipo-actions">
        {user?.role === 'student'
          ? <PipoButton to={record}>התחלת הקלטה</PipoButton>
          : <PipoButton onClick={() => navigate(-1)}>חזרה לתצוגה המקדימה</PipoButton>}
      </div>
    </div>
  )
}
