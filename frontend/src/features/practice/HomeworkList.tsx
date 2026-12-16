import type { HomeworkTask } from '../../api/client'

type Props = {
  tasks: HomeworkTask[]
  onRep?: (task: HomeworkTask, delta: number) => void
  onDelete?: (task: HomeworkTask) => void
}

/** Homework steps with a repetition counter: the goal is clean repetitions, not minutes. */
export default function HomeworkList({ tasks, onRep, onDelete }: Props) {
  if (tasks.length === 0) return null
  return (
    <ul className="homework">
      {tasks.map((t) => (
        <li key={t.id} className={t.completed ? 'done' : ''}>
          <div className="hw-text">
            <span className="hw-title">{t.title}</span>
            <span className="hw-goal">
              {t.completed ? 'בוצע' : `${t.done_reps} מתוך ${t.goal_reps} פעמים נקי`}
            </span>
          </div>
          <div className="reps" role="group" aria-label={`ספירת חזרות: ${t.title}`}>
            {Array.from({ length: t.goal_reps }, (_, i) => (
              <span key={i} className={`rep ${i < t.done_reps ? 'on' : ''}`} aria-hidden="true" />
            ))}
          </div>
          {onRep && !t.completed && (
            <button className="btn rep-btn" onClick={() => onRep(t, 1)} aria-label={`עוד פעם נקי: ${t.title}`}>
              ✓ עוד פעם נקי
            </button>
          )}
          {onRep && t.done_reps > 0 && (
            <button className="link-btn" onClick={() => onRep(t, -1)}>ביטול חזרה</button>
          )}
          {onDelete && <button className="link-btn danger-text" onClick={() => onDelete(t)}>מחיקה</button>}
        </li>
      ))}
    </ul>
  )
}
