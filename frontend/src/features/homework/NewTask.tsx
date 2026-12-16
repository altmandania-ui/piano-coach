import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { api, parseAnalysis, type Assignment, type HomeworkTask, type Student } from '../../api/client'
import Avatar from '../../ui/pipo/Avatar'
import { FieldCard, HomeworkCard, RowCard, SectionTitle } from '../../ui/pipo/Cards'
import { Choice, PipoButton, ScreenHeader } from '../../ui/pipo/Controls'
import { barsLabel, dots, dueLong, dueShort, firstName } from '../../ui/pipo/format'

const HANDS = ['יד ימין', 'יד שמאל', 'שתי ידיים']
type Range = { from: number; to: number }

/** "2026-12-21T16:00" for a datetime-local input, from a local ISO time. */
const forInput = (iso: string) => iso.slice(0, 16)

/**
 * A new home task, in three steps from Figma "Teacher • 3 / משימה חדשה", "4 / תצוגה מקדימה" and
 * "5 / המשימה נשלחה": choose the piece, the bars, the hand and tempo, the directions and the due time;
 * check it as the family will see it; send.
 */
export default function NewTask() {
  const { id } = useParams()
  const studentId = Number(id)
  const [student, setStudent] = useState<Student | null>(null)
  const [pieces, setPieces] = useState<Assignment[]>([])
  const [suggested, setSuggested] = useState<Range[]>([])
  const [step, setStep] = useState<'form' | 'preview' | 'sent'>('form')
  const [sent, setSent] = useState<HomeworkTask | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [pieceId, setPieceId] = useState<number | null>(null)
  const [range, setRange] = useState<Range>({ from: 1, to: 4 })
  const [hand, setHand] = useState(HANDS[0])
  const [bpm, setBpm] = useState(60)
  const [directions, setDirections] = useState('')
  const [due, setDue] = useState('')

  useEffect(() => {
    api.getStudent(studentId).then(setStudent).catch((e) => setError(e.message))
    api.listAssignments(studentId).then((a) => { setPieces(a); setPieceId((p) => p ?? a[0]?.id ?? null) }).catch(() => undefined)
    api.listLessons(studentId).then((ls) => {
      const next = ls.filter((l) => l.status === 'scheduled' && new Date(l.starts_at).getTime() > Date.now())
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0]
      if (next) setDue((d) => d || forInput(next.starts_at))
    }).catch(() => undefined)
    // Suggest the whole take and the stretch around its weakest bar, from the latest recording.
    api.listSessions(studentId).then((ss) => {
      const a = ss[0] && parseAnalysis(ss[0])
      if (!a?.bar_count) return
      const whole = { from: 1, to: a.bar_count }
      const weak = a.problem_bars[0]
      const focus = weak ? { from: Math.max(1, weak - 1), to: Math.min(a.bar_count, weak + 1) } : null
      setSuggested(focus && (focus.from !== 1 || focus.to !== a.bar_count) ? [whole, focus] : [whole])
      setRange(whole)
      if (a.score_bpm) setBpm(Math.round(a.score_bpm))
    }).catch(() => undefined)
  }, [studentId])

  const name = firstName(student?.name) || 'התלמיד/ה'
  const piece = pieces.find((p) => p.id === pieceId)
  const draft = { bar_from: range.from, bar_to: range.to }
  const bars = barsLabel(draft)

  function review(e: FormEvent) {
    e.preventDefault()
    setError(range.to < range.from ? 'התיבה האחרונה צריכה לבוא אחרי הראשונה' : null)
    if (range.to >= range.from) setStep('preview')
  }

  async function send() {
    setBusy(true)
    setError(null)
    try {
      const task = await api.createHomework(studentId, {
        title: dots(piece?.piece_title ?? 'תרגול', bars),
        assignment_id: pieceId,
        bar_from: range.from,
        bar_to: range.to,
        tempo_bpm: bpm,
        hand,
        directions: directions.trim() || null,
        due_at: due ? `${due}:00` : null,
      })
      setSent(task)
      setStep('sent')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (step === 'sent' && sent) {
    return (
      <div className="pipo-screen">
        <div className="pipo-stage">
          <Avatar state="celebrate" size={148} className="is-hop" />
          <h2>המשימה נשלחה</h2>
          <p>{dots(piece?.piece_title, bars)}</p>
        </div>
        <div className="pipo-list">
          <RowCard tone="mint" title={name} detail="הנחיות לנגינה בבית" end="לצפייה" endTone="good" to={`/students/${studentId}/tasks/${sent.id}?view=student`} />
          <RowCard tone="mint" title={`הורה של ${name}`} detail="יעד התרגול וטיפ לליווי בבית" end="לצפייה" endTone="good" to={`/students/${studentId}/tasks/${sent.id}?view=family`} />
        </div>
        <div className="pipo-actions">
          <PipoButton variant="secondary" to={`/students/${studentId}/progress`}>מעקב אחרי התרגול של {name}</PipoButton>
          <PipoButton to="/today">חזרה למסך המורה</PipoButton>
        </div>
      </div>
    )
  }

  if (step === 'preview') {
    return (
      <div className="pipo-screen">
        <ScreenHeader title="בדיקה לפני שליחה" />
        <HomeworkCard title={piece?.piece_title ?? 'תרגול'} due={due ? dueShort(due) : undefined} line={dots(bars, hand)} directions={directions.trim() || undefined} />
        <SectionTitle>מי יקבל את המשימה?</SectionTitle>
        <div className="pipo-list">
          <RowCard title={name} detail="הנחיות לנגינה מהדף" end="תלמיד/ה" endTone="good" />
          <RowCard title={`הורה של ${name}`} detail="יעד התרגול וטיפ לליווי בבית" end="הורה" endTone="good" />
        </div>
        <p className="pipo-note">
          הקצב המבוקש הוא {bpm} פעימות בדקה.
          {due && <><br />יש לתרגל עד {dueLong(due)}.</>}
        </p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="pipo-actions">
          <PipoButton variant="text" onClick={() => setStep('form')}>עריכת המשימה</PipoButton>
          <PipoButton onClick={send} disabled={busy}>{busy ? 'שולחים…' : `שליחה ל${name} ולהורה`}</PipoButton>
        </div>
      </div>
    )
  }

  return (
    <form className="pipo-screen" onSubmit={review}>
      <ScreenHeader title="משימה חדשה" back />
      <div className="pipo-recipients">עבור {name} והורה</div>
      <FieldCard label="יצירה מהשיעור" htmlFor="nt-piece">
        {pieces.length ? (
          <select id="nt-piece" value={pieceId ?? ''} onChange={(e) => setPieceId(Number(e.target.value) || null)}>
            {pieces.map((p) => <option key={p.id} value={p.id}>{p.piece_title}</option>)}
          </select>
        ) : <strong>עוד אין יצירות. אפשר להוסיף בכרטיס התלמיד/ה.</strong>}
      </FieldCard>

      <SectionTitle>מה לתרגל?</SectionTitle>
      {suggested.length > 0 && (
        <div className="pipo-choices" role="radiogroup" aria-label="אילו תיבות">
          {suggested.map((r) => (
            <Choice key={`${r.from}-${r.to}`} selected={r.from === range.from && r.to === range.to} onSelect={() => setRange(r)}>
              {barsLabel({ bar_from: r.from, bar_to: r.to })}
            </Choice>
          ))}
        </div>
      )}
      <FieldCard label="תיבות">
        <span className="pipo-inline">
          <label>מתיבה <input type="number" min={1} value={range.from} onChange={(e) => setRange({ ...range, from: Number(e.target.value) || 1 })} /></label>
          <label>עד <input type="number" min={1} value={range.to} onChange={(e) => setRange({ ...range, to: Number(e.target.value) || 1 })} /></label>
        </span>
      </FieldCard>
      <FieldCard label="יד וקצב מבוקש">
        <span className="pipo-inline">
          <select aria-label="יד" value={hand} onChange={(e) => setHand(e.target.value)}>
            {HANDS.map((h) => <option key={h}>{h}</option>)}
          </select>
          <span aria-hidden="true">·</span>
          <label><input type="number" min={20} max={300} value={bpm} onChange={(e) => setBpm(Number(e.target.value) || 60)} /> פעימות בדקה</label>
        </span>
      </FieldCard>
      <FieldCard label={`הנחיות ל${name}`} htmlFor="nt-dir">
        <textarea id="nt-dir" rows={3} maxLength={600} value={directions} onChange={(e) => setDirections(e.target.value)}
          placeholder="נגן לאט וספור עד ארבע בכל תיבה." />
      </FieldCard>
      <FieldCard label="עד השיעור הבא" htmlFor="nt-due">
        <input id="nt-due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
      </FieldCard>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="pipo-actions">
        <PipoButton type="submit" disabled={!pieceId}>בדיקה לפני שליחה</PipoButton>
      </div>
    </form>
  )
}
