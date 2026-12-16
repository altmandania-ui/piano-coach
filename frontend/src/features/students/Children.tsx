import { useEffect, useState } from 'react'
import { Navigate, NavLink, useParams } from 'react-router'
import { api, type Assignment, type HomeworkTask, type PracticeSession } from '../../api/client'
import { weekApi, type Week } from '../../api/week'
import { useAuth } from '../auth/useAuth'
import StudentDetail from './StudentDetail'
import { RowCard, TeacherMessage } from '../../ui/pipo/Cards'
import { PipoButton } from '../../ui/pipo/Controls'
import { WeeklyGoal } from '../../ui/pipo/Charts'
import { MoodCalendar } from '../../ui/pipo/Mood'
import { analysed, barsLabel, currentTask, dayAndDate, dots, dueShort, firstName, lengthLabel, when } from '../../ui/pipo/format'
import { useTeacherName } from '../../ui/pipo/useTeacherName'

/** "עוד יום תרגול אחד ואדם יגיע ליעד השבועי." */
function goalLine(name: string, done: number, goal: number): string {
  const left = goal - done
  if (left <= 0) return `${name} הגיע/ה ליעד השבועי. כל הכבוד!`
  if (left === 1) return `עוד יום תרגול אחד ו${name} יגיע/תגיע ליעד השבועי.`
  return `עוד ${left} ימי תרגול ו${name} יגיע/תגיע ליעד השבועי.`
}

/** The parent's home, Figma "Parent • 1 / התרגול של אדם": the new task, the week against the goal, the last recording. */
function ChildHome({ studentId, name }: { studentId: number; name: string }) {
  const teacher = useTeacherName()
  const [week, setWeek] = useState<Week | null>(null)
  const [homework, setHomework] = useState<HomeworkTask[]>([])
  const [pieces, setPieces] = useState<Assignment[]>([])
  const [sessions, setSessions] = useState<PracticeSession[]>([])

  useEffect(() => {
    weekApi.get(studentId).then(setWeek).catch(() => setWeek(null))
    api.listHomework(studentId).then(setHomework).catch(() => undefined)
    api.listAssignments(studentId).then(setPieces).catch(() => undefined)
    api.listSessions(studentId).then(setSessions).catch(() => undefined)
  }, [studentId])

  const task = currentTask(homework)
  const piece = pieces.find((p) => p.id === task?.assignment_id)
  const latest = analysed(sessions).at(-1)
  const goal = week?.practice_goal_days ?? 4
  const done = week?.days.filter((d) => d.practised).length ?? 0
  const [today] = useState(() => new Date().toISOString())

  return (
    <div className="pipo-screen">
      <div>
        <p className="pipo-kicker">אזור ההורים {'  /  '} {dayAndDate(today)}</p>
        <h1 className="pipo-hello">התרגול של {name}</h1>
      </div>
      {task ? (
        <>
          <TeacherMessage tone="lilac" pose="welcome" eyebrow={`משימה חדשה מ${teacher}`} title={piece?.piece_title ?? task.title}
            line={dots(barsLabel(task), task.due_at && dueShort(task.due_at))} />
          <PipoButton to={`/children/${studentId}/tasks/${task.id}`}>מה {teacher} ביקשה לתרגל?</PipoButton>
        </>
      ) : (
        <TeacherMessage tone="lilac" pose="ready" eyebrow={`מ${teacher}`} title="אין משימה פתוחה" line="משימה חדשה תופיע כאן אחרי השיעור" />
      )}
      {week && <WeeklyGoal days={week.days} goal={goal} />}
      {latest && (
        <RowCard title="התרגול האחרון" detail={dots(when(latest.session.created_at), lengthLabel(latest.analysis?.duration_seconds))}
          end="לדוח" to={`/report/${latest.session.id}?view=family`} />
      )}
      {week && <p className="pipo-note">{goalLine(name, done, goal)}</p>}
      {studentId && <MoodCalendar studentId={studentId} name={name} />}
      <div className="pipo-actions">
        <PipoButton variant="secondary" to={`/children/${studentId}/week`}>למעקב השבועי</PipoButton>
        <PipoButton variant="text" to={`/children/${studentId}/details`}>כל השיעורים וההקלטות</PipoButton>
      </div>
    </div>
  )
}

/** Parent view. /children/:id is the Pipo home; /children/:id/details keeps the full read-only card. */
export default function Children({ details = false }: { details?: boolean }) {
  const { user } = useAuth()
  const { id } = useParams()
  const children = user?.students ?? []
  if (children.length === 0) return <div className="pipo-screen"><p className="pipo-empty">עוד לא קושרו ילדים לחשבון. אפשר להוסיף ילד/ה בעמוד החשבון.</p></div>
  const current = children.find((c) => String(c.id) === id)
  if (!current) return <Navigate to={`/children/${children[0].id}`} replace />
  return (
    <>
      {children.length > 1 && (
        <nav className="child-switch" aria-label="בחירת ילד/ה">
          {children.map((c) => <NavLink key={c.id} to={`/children/${c.id}`}>{c.name}</NavLink>)}
        </nav>
      )}
      {details
        ? <StudentDetail key={current.id} studentId={current.id} canEdit={false} />
        : <ChildHome key={current.id} studentId={current.id} name={firstName(current.name)} />}
    </>
  )
}
