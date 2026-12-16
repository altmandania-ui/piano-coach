import { useCallback, useEffect, useState } from 'react'
import { api, type Assignment } from '../../../api/client'

/** The pieces a student is working on, each with the score file the analysis compares against. */
export default function PiecesSection({ studentId, canEdit }: { studentId: number; canEdit: boolean }) {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))
  const load = useCallback(() => {
    api.listAssignments(studentId).then(setAssignments).catch(fail)
  }, [studentId])
  useEffect(load, [load])

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    try {
      await api.createAssignment(studentId, title.trim(), notes.trim())
      setTitle('')
      setNotes('')
      load()
    } catch (err) {
      fail(err)
    }
  }

  async function attach(a: Assignment, file: File | undefined) {
    if (!file) return
    try {
      await api.uploadReference(a.id, file)
      load()
    } catch (err) {
      fail(err)
    }
  }

  return (
    <section className="panel">
      <h3>יצירות בעבודה</h3>
      {error && <p className="error" role="alert">{error}</p>}
      {assignments.length === 0 && (
        <p className="muted">{canEdit ? 'הוסיפו יצירה וצרפו את התווים שלה כקובץ MIDI, כדי שההקלטות ייבדקו מולם.' : 'עוד אין יצירות.'}</p>
      )}
      <ul className="assignments">
        {assignments.map((a) => (
          <li key={a.id}>
            <div>
              <strong>{a.piece_title}</strong>
              {a.notes && <p className="muted">{a.notes}</p>}
            </div>
            {canEdit && (
              <label className={`file ${a.reference_midi_path ? 'attached' : ''}`}>
                {a.reference_midi_path ? 'התווים צורפו (החלפה)' : 'צירוף תווים (MIDI)'}
                <input type="file" accept=".mid,.midi,audio/midi" onChange={(e) => attach(a, e.target.files?.[0])} />
              </label>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form onSubmit={add} className="stack-form">
          <label className="field">
            <span>שם היצירה</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>הנחיות לתלמיד/ה (לא חובה)</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <button type="submit" className="btn">הוספת יצירה</button>
        </form>
      )}
    </section>
  )
}
