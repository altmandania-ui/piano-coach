import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, type Lesson, type LessonStatus } from '../../../api/client'
import { billingApi, israelToday, shekels } from '../../../api/billing'
import HomeworkList from '../../practice/HomeworkList'
import LocationCard from '../../studio/LocationCard'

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
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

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

  async function cancel(lesson: Lesson) {
    try {
      const res = await billingApi.cancelLesson(lesson.id)
      setNotice(res.charged ? `השיעור בוטל. ביטול ביום השיעור עצמו: ${shekels(res.charged)} נוספו לחשבון.` : 'השיעור בוטל, ללא חיוב.')
      setConfirmId(null)
      load()
    } catch (err) {
      fail(err)
    }
  }

  async function setStatus(lesson: Lesson, status: LessonStatus) {
    try {
      await api.updateLesson(lesson.id, { status })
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
      {notice && <p className="notice" role="status">{notice}</p>}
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
          <ul className="upcoming-list">
            {upcoming.map((l) => {
              const sameDay = l.starts_at.slice(0, 10) === israelToday()
              return (
                <li key={l.id}>
                  <div className="upcoming-row">
                    <span>{fmtDate(l.starts_at)}</span>
                    {confirmId !== l.id && (
                      <button className="link-btn" onClick={() => setConfirmId(l.id)}>ביטול</button>
                    )}
                  </div>
                  {confirmId === l.id && (
                    <div className={`cancel-confirm ${sameDay && !canEdit ? 'charged' : ''}`} role="group" aria-label="אישור ביטול">
                      <p>
                        {canEdit
                          ? 'לבטל את השיעור? ביטול על ידי המורה לא מחויב.'
                          : sameDay
                            ? `השיעור היום. ביטול ביום השיעור עצמו מחויב במחיר מלא.`
                            : 'לבטל את השיעור? ביטול לפני יום השיעור הוא ללא חיוב.'}
                      </p>
                      <div className="form-actions">
                        <button className="btn danger" onClick={() => cancel(l)}>{sameDay && !canEdit ? 'לבטל ולשלם' : 'כן, לבטל'}</button>
                        <button className="btn ghost" onClick={() => setConfirmId(null)}>לא</button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {!canEdit && <LocationCard compact />}
        </div>
      )}
      {past.length === 0 && <p className="muted">עוד אין שיעורים מתועדים.</p>}
      <ol className="timeline">
        {past.map((l) => (
          <li key={l.id} className={`lesson ${l.status}`}>
            <header>
              <time>{fmtDate(l.starts_at)}</time>
              {l.status !== 'done' && <span className="status">{l.status === 'scheduled' ? 'לא תועד' : LESSON_STATUS[l.status]}</span>}
            </header>
            {canEdit && l.status === 'scheduled' && (
              <div className="status-actions" aria-label="מה קרה בשיעור?">
                <button className="btn small" onClick={() => setStatus(l, 'done')}>התקיים</button>
                <button className="btn small ghost" onClick={() => setStatus(l, 'cancelled_by_teacher')}>בוטל על ידי המורה</button>
                <button className="btn small ghost" onClick={() => setStatus(l, 'cancelled_late')}>ביטול מאוחר (לתשלום)</button>
              </div>
            )}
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
