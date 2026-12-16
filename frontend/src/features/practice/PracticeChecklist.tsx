import type { HomeworkTask } from '../../api/client'

type Props = { tasks: HomeworkTask[]; onRep: (task: HomeworkTask, delta: number) => void }

/** The student's homework as a short checklist: one tap per clean repetition, nothing else on the row. */
export default function PracticeChecklist({ tasks, onRep }: Props) {
  return (
    <ul className="checklist-rows">
      {tasks.map((t) => (
        <li key={t.id}>
          <button className="rep-add" dir="ltr" onClick={() => onRep(t, 1)} aria-label={`עוד פעם נקי: ${t.title}`}>+1</button>
          <div className="checklist-text">
            <span className="checklist-title">{t.title}</span>
            <span className="checklist-count">
              <span className="reps" aria-hidden="true">
                {Array.from({ length: t.goal_reps }, (_, i) => <span key={i} className={`rep ${i < t.done_reps ? 'on' : ''}`} />)}
              </span>
              {t.done_reps} מתוך {t.goal_reps}
            </span>
          </div>
          {t.done_reps > 0 && (
            <button className="rep-undo" onClick={() => onRep(t, -1)} aria-label={`ביטול חזרה: ${t.title}`} title="ביטול חזרה">↺</button>
          )}
        </li>
      ))}
    </ul>
  )
}
