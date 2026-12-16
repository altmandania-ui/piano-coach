import { useCallback, useEffect, useState } from 'react'
import { api, type Assignment } from '../../../api/client'
import ScorePage from '../../../ui/ScorePage'
import { shrinkPhoto } from '../../../ui/shrinkPhoto'

type Draft = { piece_title: string; book: string; pages: string; notes: string }
const draftOf = (a?: Assignment): Draft =>
  ({ piece_title: a?.piece_title ?? '', book: a?.book ?? '', pages: a?.pages ?? '', notes: a?.notes ?? '' })

function PieceFields({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...draft, [k]: e.target.value })
  return (
    <>
      <label className="field">
        <span>שם היצירה</span>
        <input value={draft.piece_title} onChange={set('piece_title')} />
      </label>
      <div className="field-row">
        <label className="field">
          <span>ספר</span>
          <input value={draft.book} onChange={set('book')} placeholder="למשל: פסנתר לילדים 2" />
        </label>
        <label className="field field-short">
          <span>עמוד</span>
          <input value={draft.pages} onChange={set('pages')} inputMode="numeric" placeholder="12" />
        </label>
      </div>
      <label className="field">
        <span>הנחיות לתלמיד/ה (לא חובה)</span>
        <input value={draft.notes} onChange={set('notes')} />
      </label>
    </>
  )
}

/** The pieces a student is working on: where they are in the book, a photo of the page, and the score file for analysis. */
export default function PiecesSection({ studentId, canEdit }: { studentId: number; canEdit: boolean }) {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [adding, setAdding] = useState<Draft>(draftOf())
  const [editing, setEditing] = useState<{ id: number; draft: Draft } | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))
  const load = useCallback(() => {
    api.listAssignments(studentId).then(setAssignments).catch(fail)
  }, [studentId])
  useEffect(load, [load])

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!adding.piece_title.trim()) return
    setError(null)
    try {
      await api.createAssignment(studentId, adding.piece_title.trim(), adding.notes.trim(), adding.book.trim(), adding.pages.trim())
      setAdding(draftOf())
      load()
    } catch (err) {
      fail(err)
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    setError(null)
    try {
      await api.updateAssignment(editing.id, editing.draft)
      setEditing(null)
      load()
    } catch (err) {
      fail(err)
    }
  }

  async function run(id: number, action: () => Promise<unknown>) {
    setBusyId(id)
    setError(null)
    try {
      await action()
      load()
    } catch (err) {
      fail(err)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="panel">
      <h3>יצירות בעבודה</h3>
      {error && <p className="error" role="alert">{error}</p>}
      {assignments.length === 0 && (
        <p className="muted">{canEdit ? 'הוסיפו יצירה עם הספר והעמוד, כדי שהתלמיד/ה יפתח/תפתח בבית את העמוד הנכון.' : 'עוד אין יצירות.'}</p>
      )}
      <ul className="assignments">
        {assignments.map((a) => editing?.id === a.id ? (
          <li key={a.id}>
            <form onSubmit={save} className="stack-form piece-edit">
              <PieceFields draft={editing.draft} onChange={(draft) => setEditing({ id: a.id, draft })} />
              <div className="form-actions">
                <button type="submit" className="btn primary">שמירה</button>
                <button type="button" className="btn ghost" onClick={() => setEditing(null)}>ביטול</button>
              </div>
            </form>
          </li>
        ) : (
          <li key={a.id} className="piece-item">
            <div className="piece-head">
              <strong>{a.piece_title}</strong>
              {canEdit && <button type="button" className="link-btn" onClick={() => setEditing({ id: a.id, draft: draftOf(a) })}>עריכה</button>}
            </div>
            <ScorePage assignment={a} compact />
            {a.notes && <p className="muted">{a.notes}</p>}
            {canEdit && (
              <div className="piece-files">
                <label className={`file ${a.score_image_path ? 'attached' : ''}`} aria-busy={busyId === a.id}>
                  {busyId === a.id ? 'מעלה…' : a.score_image_path ? 'צילום חדש של העמוד' : 'צילום העמוד'}
                  <input type="file" accept="image/*" disabled={busyId === a.id}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) run(a.id, async () => api.uploadScoreImage(a.id, await shrinkPhoto(file)))
                    }} />
                </label>
                {a.score_image_path && (
                  <button type="button" className="link-btn" disabled={busyId === a.id}
                    onClick={() => run(a.id, () => api.deleteScoreImage(a.id))}>הסרת הצילום</button>
                )}
                <label className={`file ${a.reference_midi_path ? 'attached' : ''}`}>
                  {a.reference_midi_path ? 'קובץ MIDI צורף (החלפה)' : 'קובץ MIDI לבדיקת ההקלטות'}
                  <input type="file" accept=".mid,.midi,audio/midi"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) run(a.id, () => api.uploadReference(a.id, file))
                    }} />
                </label>
              </div>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form onSubmit={add} className="stack-form">
          <h4>יצירה חדשה</h4>
          <PieceFields draft={adding} onChange={setAdding} />
          <button type="submit" className="btn">הוספת יצירה</button>
        </form>
      )}
    </section>
  )
}
