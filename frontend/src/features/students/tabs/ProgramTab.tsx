import { useCallback, useEffect, useState } from 'react'
import { api, type ProgramItem, type ProgramKind, type ProgramStatus } from '../../../api/client'

const KIND: Record<ProgramKind, string> = { piece: 'יצירה', technique: 'טכניקה', theory: 'תיאוריה', performance: 'הופעה' }
const STATUS: Record<ProgramStatus, string> = { planned: 'מתוכנן', in_progress: 'בעבודה', done: 'הושלם' }
const NEXT: Record<ProgramStatus, ProgramStatus> = { planned: 'in_progress', in_progress: 'done', done: 'planned' }

export default function ProgramTab({ studentId, canEdit }: { studentId: number; canEdit: boolean }) {
  const [items, setItems] = useState<ProgramItem[]>([])
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<ProgramKind>('piece')
  const [term, setTerm] = useState('')
  const [error, setError] = useState<string | null>(null)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))
  const load = useCallback(() => {
    api.listProgram(studentId).then(setItems).catch(fail)
  }, [studentId])
  useEffect(load, [load])

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    try {
      await api.createProgramItem(studentId, { title: title.trim(), kind, term: term.trim() || null })
      setTitle('')
      load()
    } catch (err) {
      fail(err)
    }
  }

  async function cycle(item: ProgramItem) {
    try {
      const updated = await api.updateProgramItem(item.id, { status: NEXT[item.status] })
      setItems((prev) => prev.map((x) => (x.id === item.id ? updated : x)))
    } catch (err) {
      fail(err)
    }
  }

  async function remove(item: ProgramItem) {
    try {
      await api.deleteProgramItem(item.id)
      load()
    } catch (err) {
      fail(err)
    }
  }

  const done = items.filter((i) => i.status === 'done').length
  const terms = [...new Set(items.map((i) => i.term ?? ''))]

  return (
    <div className="tab-body">
      {error && <p className="error" role="alert">{error}</p>}
      {items.length > 0 && (
        <div className="program-progress">
          <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}
            aria-label="התקדמות בתוכנית השנתית">
            <span style={{ inlineSize: `${(done / items.length) * 100}%` }} />
          </div>
          <span>{done} מתוך {items.length} הושלמו השנה</span>
        </div>
      )}
      {items.length === 0 && <p className="muted">{canEdit ? 'עוד אין תוכנית. הוסיפו יצירות, טכניקה ותיאוריה לשנה.' : 'המורה עוד לא בנתה תוכנית שנתית.'}</p>}

      {terms.map((t) => (
        <section key={t} className="program-term">
          {t && <h4>{t}</h4>}
          <ul className="program">
            {items.filter((i) => (i.term ?? '') === t).map((i) => (
              <li key={i.id} className={i.status}>
                <span className="kind">{KIND[i.kind]}</span>
                <span className="program-title">{i.title}</span>
                {canEdit ? (
                  <button className={`status-chip ${i.status}`} onClick={() => cycle(i)} aria-label={`מצב: ${STATUS[i.status]}. לחיצה לשינוי`}>
                    {STATUS[i.status]}
                  </button>
                ) : (
                  <span className={`status-chip ${i.status}`}>{STATUS[i.status]}</span>
                )}
                {canEdit && <button className="link-btn danger-text" onClick={() => remove(i)} aria-label={`מחיקה: ${i.title}`}>מחיקה</button>}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {canEdit && (
        <form onSubmit={add} className="panel program-form">
          <input placeholder="מה לומדים? למשל: ולס בלה מינור" aria-label="פריט חדש" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="row2">
            <select value={kind} onChange={(e) => setKind(e.target.value as ProgramKind)} aria-label="סוג">
              {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input placeholder="מתי? למשל: סמסטר א" aria-label="תקופה" value={term} onChange={(e) => setTerm(e.target.value)} />
          </div>
          <button className="btn">הוספה לתוכנית</button>
        </form>
      )}
    </div>
  )
}
