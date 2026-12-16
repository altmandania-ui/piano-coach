import { useState } from 'react'
import type { HomeworkIdea, LessonDraft } from '../../api/lessonRecording'

const EMPTY: LessonDraft = { learned: '', needs: [], homework: [], private_note: null }

/** The teacher's review of a lesson summary: the AI's draft (or a blank page) to edit, then approve. */
export default function SummaryForm({ initial, onApprove }: {
  initial: LessonDraft | null
  onApprove: (draft: LessonDraft) => Promise<void>
}) {
  const [draft, setDraft] = useState<LessonDraft>(initial ?? EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = <K extends keyof LessonDraft>(key: K, value: LessonDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const setNeed = (i: number, v: string) => set('needs', draft.needs.map((n, j) => (j === i ? v : n)))
  const setHw = (i: number, v: Partial<HomeworkIdea>) => set('homework', draft.homework.map((h, j) => (j === i ? { ...h, ...v } : h)))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!draft.learned.trim()) return setError('כתבו בקצרה מה למדו בשיעור.')
    setSaving(true)
    setError(null)
    try {
      await onApprove({
        ...draft,
        needs: draft.needs.filter((n) => n.trim()),
        homework: draft.homework.filter((h) => h.title.trim()),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setSaving(false)
    }
  }

  return (
    <form className="summary-form" onSubmit={submit}>
      <label className="field">
        <span>מה למדנו בשיעור</span>
        <small className="muted">התלמיד/ה וההורים יראו את זה</small>
        <textarea rows={4} value={draft.learned} onChange={(e) => set('learned', e.target.value)} />
      </label>

      <fieldset className="field-group">
        <legend>מה צריך לשפר</legend>
        <small className="muted">רק אצלך: יופיע בכרטיס "מה צריך" של התלמיד/ה</small>
        {draft.needs.map((n, i) => (
          <div key={i} className="row-input">
            <textarea rows={2} value={n} onChange={(e) => setNeed(i, e.target.value)} aria-label={`צורך ${i + 1}`} />
            <button type="button" className="icon-btn" aria-label="הסרה" onClick={() => set('needs', draft.needs.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button type="button" className="link-btn" onClick={() => set('needs', [...draft.needs, ''])}>+ הוספה</button>
      </fieldset>

      <fieldset className="field-group">
        <legend>שיעורי בית</legend>
        <small className="muted">יתווספו לרשימת התרגילים של התלמיד/ה</small>
        {draft.homework.map((h, i) => (
          <div key={i} className="row-input hw-row">
            <textarea rows={2} value={h.title} onChange={(e) => setHw(i, { title: e.target.value })} aria-label={`תרגיל ${i + 1}`} />
            <label className="reps-input">
              <input type="number" min={1} max={10} value={h.goal_reps}
                onChange={(e) => setHw(i, { goal_reps: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} />
              <span>פעמים</span>
            </label>
            <button type="button" className="icon-btn" aria-label="הסרה" onClick={() => set('homework', draft.homework.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button type="button" className="link-btn" onClick={() => set('homework', [...draft.homework, { title: '', goal_reps: 3 }])}>+ הוספת תרגיל</button>
      </fieldset>

      <label className="field">
        <span>הערה פרטית</span>
        <small className="muted">רק את רואה אותה</small>
        <textarea rows={2} value={draft.private_note ?? ''} onChange={(e) => set('private_note', e.target.value || null)} />
      </label>

      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="btn primary" disabled={saving}>{saving ? 'שומר…' : 'אישור ושמירה'}</button>
    </form>
  )
}
