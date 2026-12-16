import { useState } from 'react'
import type { StudentDetails } from '../../api/client'

/** Suggestions only: the teacher can type any level she uses. */
const LEVELS = ['מתחיל/ה', 'שנה ראשונה', 'שנה שנייה', 'שנה שלישית', 'מתקדם/ת']

export const EMPTY_STUDENT: StudentDetails = {
  name: '', level: null, age: null, parent_name: null, parent_phone: null, notes: null,
}

type Props = {
  initial?: StudentDetails
  submitLabel: string
  onSubmit: (details: StudentDetails) => Promise<void>
  onCancel?: () => void
}

/** The student's onboarding details, filled in by the teacher. Used for adding and for editing. */
export default function StudentForm({ initial = EMPTY_STUDENT, submitLabel, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initial.name)
  const [level, setLevel] = useState(initial.level ?? '')
  const [age, setAge] = useState(initial.age?.toString() ?? '')
  const [parentName, setParentName] = useState(initial.parent_name ?? '')
  const [parentPhone, setParentPhone] = useState(initial.parent_phone ?? '')
  const [notes, setNotes] = useState(initial.notes ?? '')
  const [price, setPrice] = useState(initial.lesson_price?.toString() ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit({
        name: name.trim(),
        level: level.trim() || null,
        age: age ? Number(age) : null,
        parent_name: parentName.trim() || null,
        parent_phone: parentPhone.trim() || null,
        notes: notes.trim() || null,
        lesson_price: price === '' ? null : Number(price),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="student-form">
      <label className="field">
        <span>שם התלמיד/ה</span>
        <input required maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="field-row">
        <label className="field">
          <span>רמה</span>
          <input list="student-levels" maxLength={40} value={level} onChange={(e) => setLevel(e.target.value)} placeholder="מתחיל/ה" />
          <datalist id="student-levels">{LEVELS.map((l) => <option key={l} value={l} />)}</datalist>
        </label>
        <label className="field field-short">
          <span>גיל</span>
          <input type="number" inputMode="numeric" min={3} max={99} value={age} onChange={(e) => setAge(e.target.value)} />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>שם ההורה</span>
          <input maxLength={80} autoComplete="off" value={parentName} onChange={(e) => setParentName(e.target.value)} />
        </label>
        <label className="field">
          <span>טלפון ההורה</span>
          <input type="tel" inputMode="tel" dir="ltr" maxLength={30} value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} placeholder="050-0000000" />
        </label>
      </div>
      <label className="field">
        <span>מחיר לשיעור (₪)</span>
        <input type="number" inputMode="numeric" min={0} max={5000} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="המחיר הרגיל" />
        <small className="muted">ריק = מחיר השיעור הרגיל שקבעת בעמוד התשלומים</small>
      </label>
      <label className="field">
        <span>הערות</span>
        <textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="רקע מוזיקלי, מטרות, מה חשוב לזכור" />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'שומרים…' : submitLabel}</button>
        {onCancel && <button type="button" className="btn" onClick={onCancel}>ביטול</button>}
      </div>
    </form>
  )
}
