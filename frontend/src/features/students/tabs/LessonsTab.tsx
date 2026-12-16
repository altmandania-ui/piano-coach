import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, type Lesson, type LessonStatus } from '../../../api/client'
import HomeworkList from '../../practice/HomeworkList'

const LESSON_STATUS: Record<LessonStatus, string> = {
  scheduled: 'מתוכנן',
  done: 'התקיים',
  cancelled_by_teacher: 'בוטל על ידי המורה',
  cancelled_early: 'בוטל מראש',
  cancelled_late: 'בוטל ביום השיעור (לתשלום)',
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

function nowLocalInput(): string {
  const d = new Date()
  d.setMinutes(0, 0, 0)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export default function LessonsTab({ studentId, canEdit }: { studentId: number; canEdit: boolean }) {
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [error, setError] = useState<string | null>(null)
  const [now] = useState(() => new Date())
  const [open, setOpen] = useState(false)
  const [startsAt, setStartsAt] = useState(nowLocalInput)
  const [learned, setLearned] = useState('')
  const [privateNote, setPrivateNote] = useState('')
  const [steps, setSteps] = useState<{ title: string; reps: number }[]>([{ title: '', reps: 3 }])

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))
  const load = useCallback(() => {
    api.listLessons(studentId).then(setLessons).catch(fail)
  }, [studentId])
  useEffect(load, [load])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    try {
      const lesson = await api.createLesson(studentId, {
        starts_at: startsAt, status: 'done', learned: learned.trim() || null, private_note: privateNote.trim() || null,
      })
      for (const s of steps.filter((s) => s.title.trim())) {
        await api.createHomework(studentId, { lesson_id: lesson.id, title: s.title.trim(), goal_reps: s.reps })
      }
      setLearned('')
      setPrivateNote('')
      setSteps([{ title: '', reps: 3 }])
      setOpen(false)
      load()
    } catch (err) {
      fail(err)
    }
  }

  // Future lessons that are only scheduled go in a short "coming up" list; the timeline is the log.
  const isUpcoming = (l: Lesson) => l.status === 'scheduled' && new Date(l.starts_at) >= now
  const upcoming = lessons.filter(isUpcoming).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 3)
  const past = lessons.filter((l) => !isUpcoming(l))
  // The lesson to record: today's (even if it has started), otherwise the next one.
  const today = now.toDateString()
  const toRecord = lessons
    .filter((l) => l.status === 'scheduled' && (new Date(l.starts_at).toDateString() === today || new Date(l.starts_at) >= now))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0]

  return (
    <div className="tab-body">
      {error && <p className="error" role="alert">{error}</p>}
      {canEdit && !open && (
        <div className="form-actions">
          {toRecord && <Link className="btn primary" to={`/lessons/${toRecord.id}/record`}>הקלטת השיעור וסיכום</Link>}
          <button className={`btn ${toRecord ? '' : 'primary'}`} onClick={() => setOpen(true)}>תיעוד בלי הקלטה</button>
        </div>
      )}
      {canEdit && open && (
        <form onSubmit={save} className="panel lesson-form">
          <h3>תיעוד שיעור</h3>
          <label className="field">
            <span>מתי</span>
            <input type="datetime-local" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </label>
          <label className="field">
            <span>מה למדנו (התלמיד/ה וההורים יראו)</span>
            <textarea rows={3} value={learned} onChange={(e) => setLearned(e.target.value)} />
          </label>
          <fieldset className="steps">
            <legend>שיעורי בית בצעדים קטנים</legend>
            {steps.map((s, i) => (
              <div key={i} className="step-row">
                <input aria-label={`צעד ${i + 1}`} placeholder="למשל: תיבות 5–8, יד ימין, לאט" value={s.title}
                  onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <label className="reps-input">
                  <input type="number" min={1} max={20} value={s.reps} aria-label="כמה פעמים נקי"
                    onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, reps: Number(e.target.value) || 1 } : x)))} />
                  <span>פעמים</span>
                </label>
              </div>
            ))}
            <button type="button" className="link-btn" onClick={() => setSteps([...steps, { title: '', reps: 3 }])}>+ עוד צעד</button>
          </fieldset>
          <label className="field">
            <span>הערה פרטית (רק את רואה)</span>
            <textarea rows={2} value={privateNote} onChange={(e) => setPrivateNote(e.target.value)} />
          </label>
          <div className="form-actions">
            <button className="btn primary">שמירת השיעור</button>
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>ביטול</button>
          </div>
        </form>
      )}

      {upcoming.length > 0 && (
        <div className="upcoming">
          <h4>השיעורים הקרובים</h4>
          <ul className="plain-list">{upcoming.map((l) => <li key={l.id}>{fmtDate(l.starts_at)}</li>)}</ul>
        </div>
      )}
      {past.length === 0 && <p className="muted">עוד אין שיעורים מתועדים.</p>}
      <ol className="timeline">
        {past.map((l) => (
          <li key={l.id} className={`lesson ${l.status}`}>
            <header>
              <time>{fmtDate(l.starts_at)}</time>
              {l.status !== 'done' && <span className="status">{LESSON_STATUS[l.status]}</span>}
            </header>
            {l.learned && <p className="learned">{l.learned}</p>}
            <HomeworkList tasks={l.homework} />
            {l.private_note && <p className="private-note">{l.private_note}</p>}
            {canEdit && !l.learned && !l.status.startsWith('cancelled') && (
              <Link className="link-btn" to={`/lessons/${l.id}/record`}>הקלטה וסיכום לשיעור הזה</Link>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
