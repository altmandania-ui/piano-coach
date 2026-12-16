import { useCallback, useEffect, useState } from 'react'
import { api, type HomeworkTask } from '../../../api/client'
import HomeworkList from '../../practice/HomeworkList'

type Props = { studentId: number; canEdit: boolean; canTick: boolean }

export default function HomeworkTab({ studentId, canEdit, canTick }: Props) {
  const [tasks, setTasks] = useState<HomeworkTask[]>([])
  const [title, setTitle] = useState('')
  const [reps, setReps] = useState(3)
  const [error, setError] = useState<string | null>(null)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))
  const load = useCallback(() => {
    api.listHomework(studentId).then(setTasks).catch(fail)
  }, [studentId])
  useEffect(load, [load])

  async function rep(t: HomeworkTask, delta: number) {
    try {
      const updated = await api.updateHomework(t.id, { done_reps: Math.max(0, t.done_reps + delta) })
      setTasks((prev) => prev.map((x) => (x.id === t.id ? updated : x)))
    } catch (err) {
      fail(err)
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    try {
      await api.createHomework(studentId, { title: title.trim(), goal_reps: reps })
      setTitle('')
      load()
    } catch (err) {
      fail(err)
    }
  }

  async function remove(t: HomeworkTask) {
    try {
      await api.deleteHomework(t.id)
      load()
    } catch (err) {
      fail(err)
    }
  }

  const open = tasks.filter((t) => !t.completed)
  const done = tasks.filter((t) => t.completed)

  return (
    <div className="tab-body">
      {error && <p className="error" role="alert">{error}</p>}
      {open.length === 0 ? (
        <p className="muted">{tasks.length ? 'כל שיעורי הבית בוצעו. כל הכבוד!' : 'אין כרגע שיעורי בית.'}</p>
      ) : (
        <HomeworkList tasks={open} onRep={canTick ? rep : undefined} onDelete={canEdit ? remove : undefined} />
      )}
      {canEdit && (
        <form onSubmit={add} className="step-row add-step">
          <input placeholder="צעד חדש, למשל: סולם רה מז'ור, שתי ידיים" aria-label="צעד חדש" value={title} onChange={(e) => setTitle(e.target.value)} />
          <label className="reps-input">
            <input type="number" min={1} max={20} value={reps} aria-label="כמה פעמים נקי" onChange={(e) => setReps(Number(e.target.value) || 1)} />
            <span>פעמים</span>
          </label>
          <button className="btn">הוספה</button>
        </form>
      )}
      {done.length > 0 && (
        <details className="done-list">
          <summary>בוצעו ({done.length})</summary>
          <HomeworkList tasks={done} onRep={canTick ? rep : undefined} onDelete={canEdit ? remove : undefined} />
        </details>
      )}
    </div>
  )
}
