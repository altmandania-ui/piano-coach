import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { api, type HomeworkTask, type PracticeSession, type Student } from '../../api/client'
import { weekApi, type Week } from '../../api/week'
import { useAuth } from '../auth/useAuth'
import { Feedback, RowCard, SectionTitle } from '../../ui/pipo/Cards'
import { PipoButton, ScreenHeader } from '../../ui/pipo/Controls'
import { TempoHistory, WeeklyGoal } from '../../ui/pipo/Charts'
import { MoodCalendar } from '../../ui/pipo/Mood'
import { analysed, barsLabel, currentTask, dayMonth, dots, firstName, lengthLabel, weekday } from '../../ui/pipo/format'
import { useTeacherName } from '../../ui/pipo/useTeacherName'

/**
 * A student's week and tempo. For the teacher it is Figma "Teacher • 2 / התקדמות של אדם"
 * (/students/:id/progress); for a parent, "Parent • 3 / מעקב שבועי" (/children/:id/week).
 */
export default function StudentProgress() {
  const { id } = useParams()
  const studentId = Number(id)
  const { user } = useAuth()
  const teacherView = user?.role === 'teacher'
  const teacher = useTeacherName()

  const [student, setStudent] = useState<Student | null>(null)
  const [week, setWeek] = useState<Week | null>(null)
  const [sessions, setSessions] = useState<PracticeSession[]>([])
  const [homework, setHomework] = useState<HomeworkTask[]>([])
  const [titles, setTitles] = useState<Record<number, string>>({})
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fail = (e: Error) => setError(e.message)
    api.getStudent(studentId).then(setStudent).catch(fail)
    weekApi.get(studentId).then(setWeek).catch(fail)
    api.listSessions(studentId).then(setSessions).catch(fail)
    api.listHomework(studentId).then(setHomework).catch(() => undefined)
    api.listAssignments(studentId).then((a) => setTitles(Object.fromEntries(a.map((x) => [x.id, x.piece_title])))).catch(() => undefined)
  }, [studentId])

  const name = firstName(student?.name)
  const task = currentTask(homework)
  const all = analysed(sessions)
  const relevant = task?.assignment_id ? all.filter((x) => x.session.assignment_id === task.assignment_id) : all
  const points = relevant.filter((x) => x.bpm).slice(-3).map((x) => ({ label: dayMonth(x.session.created_at), bpm: x.bpm! }))
  const pieceTitle = task?.assignment_id ? titles[task.assignment_id] : task?.title
  const latest = all.at(-1)

  return (
    <div className="pipo-screen">
      <ScreenHeader title={teacherView ? `ההתקדמות של ${name}` : `השבוע של ${name}`} back />
      {error && <p className="error" role="alert">{error}</p>}
      {week && <WeeklyGoal days={week.days} goal={week.practice_goal_days ?? 4} />}
      <MoodCalendar studentId={studentId} name={name} />
      <TempoHistory points={points} target={task?.tempo_bpm} detail={task ? dots(pieceTitle, barsLabel(task)) : undefined} />

      {teacherView ? (
        <>
          <SectionTitle>הקלטה אחרונה</SectionTitle>
          {latest ? (
            <RowCard tone="white" to={`/report/${latest.session.id}?view=teacher`}
              title={dots(weekday(latest.session.created_at), dayMonth(latest.session.created_at))}
              detail={dots(latest.session.assignment_id ? titles[latest.session.assignment_id] : 'נגינה חופשית', lengthLabel(latest.analysis?.duration_seconds))}
              end={latest.bpm ? `${latest.bpm} BPM` : latest.session.accuracy_percent != null ? `${Math.round(latest.session.accuracy_percent)}%` : undefined}
              endTone="strong" />
          ) : <p className="pipo-empty">עוד אין הקלטות.</p>}
          <div className="pipo-actions">
            {latest && <PipoButton variant="text" to={`/report/${latest.session.id}?view=teacher`}>לניתוח הביצוע</PipoButton>}
            <PipoButton variant="quiet" to={`/students/${studentId}`}>כל הפרטים של {name}</PipoButton>
            <PipoButton to={`/students/${studentId}/tasks/new`}>יצירת משימה ל{name}</PipoButton>
          </div>
        </>
      ) : (
        <>
          {points.length >= 2 && <TempoTrend name={name} teacher={teacher} first={points[0]} last={points.at(-1)!} task={task} />}
          <div className="pipo-actions">
            {latest && <PipoButton to={`/report/${latest.session.id}?view=family`}>לדוח התרגול האחרון</PipoButton>}
            {task && <PipoButton variant="text" to={`/children/${studentId}/tasks/${task.id}`}>למשימה של {teacher}</PipoButton>}
          </div>
        </>
      )}
    </div>
  )
}

/** The parent's one-paragraph reading of the tempo chart. */
function TempoTrend({ name, teacher, first, last, task }: {
  name: string; teacher: string; first: { label: string; bpm: number }; last: { label: string; bpm: number }; task: HomeworkTask | null
}) {
  const rising = last.bpm > first.bpm
  const ask = task?.bar_to ? ` ${teacher} ביקשה להתמקד במעבר לתיבה ${task.bar_to}.` : ''
  return (
    <Feedback tone={rising ? 'mint' : 'note'} title={rising ? 'הקצב עולה בהדרגה' : 'הקצב עוד לא יציב'}>
      <p>ב־{first.label} {name} ניגן/ה {first.bpm} פעימות בדקה, ובהקלטה האחרונה {last.bpm}.{ask}</p>
    </Feedback>
  )
}
