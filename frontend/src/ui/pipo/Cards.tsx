import type { ReactNode } from 'react'
import { Link } from 'react-router'
import Avatar, { type AvatarState } from './Avatar'
import { ForwardMark } from './Controls'

/** Surface colours used across the Figma cards. */
export type Tone = 'lilac' | 'soft' | 'butter' | 'mint' | 'note' | 'white' | 'grey'

/** "Pipo / Teacher message": the big coloured card with Pipo, a small line, a title and a detail line. */
export function TeacherMessage({ tone = 'lilac', pose = 'welcome', eyebrow, title, line }: {
  tone?: Tone; pose?: AvatarState; eyebrow?: ReactNode; title: ReactNode; line?: ReactNode
}) {
  return (
    <section className={`pipo-message tone-${tone}`}>
      <div className="pipo-message-text">
        {eyebrow && <p className="pipo-eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
        {line && <p className="pipo-message-line">{line}</p>}
      </div>
      <Avatar state={pose} size={131} />
    </section>
  )
}

/** "Pipo / Instruction": a numbered step before recording. */
export function Instruction({ n, title, detail }: { n: number; title: ReactNode; detail?: ReactNode }) {
  return (
    <li className="pipo-instruction">
      <span className="pipo-step" aria-hidden="true">{n}</span>
      <span className="pipo-row-text"><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
    </li>
  )
}

/** "Pipo / Privacy": a white card with a short title and a paragraph. */
export function InfoCard({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="pipo-info">
      <h3>{title}</h3>
      <div className="pipo-info-body">{children}</div>
    </section>
  )
}

/** "Pipo / Feedback" and "Pipo / Family tip": a coloured card with a bold title and a paragraph. */
export function Feedback({ tone = 'mint', title, children }: { tone?: Tone; title: ReactNode; children: ReactNode }) {
  return (
    <section className={`pipo-feedback tone-${tone}`}>
      <h3>{title}</h3>
      <div className="pipo-feedback-body">{children}</div>
    </section>
  )
}

/** "Pipo / Metric": a label and one big number. Two sit side by side in a `MetricPair`. */
export function Metric({ tone = 'soft', label, value }: { tone?: Tone; label: ReactNode; value: ReactNode }) {
  return (
    <div className={`pipo-metric tone-${tone}`}>
      <span>{label}</span>
      <strong dir="ltr">{value}</strong>
    </div>
  )
}

export function MetricPair({ children }: { children: ReactNode }) {
  return <div className="pipo-metrics">{children}</div>
}

/**
 * A row card with a title, a detail line and something on the far end. One shape covers several Figma
 * components: "Recipient" (white, "לצפייה"), "Delivery" (mint, "נשלח"), "Practice log" (BPM) and
 * "Summary".
 */
export function RowCard({ tone = 'white', title, detail, end, endTone, to }: {
  tone?: Tone; title: ReactNode; detail?: ReactNode; end?: ReactNode; endTone?: 'link' | 'good' | 'strong'; to?: string
}) {
  const body = (
    <>
      <span className="pipo-row-text"><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
      {end && <span className={`pipo-row-end is-${endTone ?? 'link'}`}>{end}</span>}
    </>
  )
  return to
    ? <Link className={`pipo-row tone-${tone}`} to={to}>{body}</Link>
    : <div className={`pipo-row tone-${tone}`}>{body}</div>
}

/** "Pipo / Assignment field": a small grey label over a value. Pass `children` to put an input in place of the value. */
export function FieldCard({ label, value, children, htmlFor }: { label: ReactNode; value?: ReactNode; children?: ReactNode; htmlFor?: string }) {
  return (
    <div className="pipo-field">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span className="pipo-field-label">{label}</span>}
      {children ?? <strong>{value}</strong>}
    </div>
  )
}

/** "Pipo / Student": a student with an initial, a detail line and a forward chevron. */
export function StudentRow({ name, detail, to }: { name: string; detail?: ReactNode; to: string }) {
  return (
    <Link className="pipo-student" to={to}>
      <span className="pipo-initial" aria-hidden="true">{name.trim().charAt(0)}</span>
      <span className="pipo-row-text"><strong>{name}</strong>{detail && <small>{detail}</small>}</span>
      <ForwardMark />
    </Link>
  )
}

/** "Pipo / Homework": the lilac card of one assignment: title, due pill, bars and hand, and the teacher's directions. */
export function HomeworkCard({ title, due, line, directions }: { title: ReactNode; due?: ReactNode; line?: ReactNode; directions?: ReactNode }) {
  return (
    <section className="pipo-homework">
      <div className="pipo-homework-head">
        <h2>{title}</h2>
        {due && <span className="pipo-pill tone-white">{due}</span>}
      </div>
      {line && <p className="pipo-homework-line">{line}</p>}
      {directions && <><hr /><p className="pipo-homework-directions">{directions}</p></>}
    </section>
  )
}

/** A section title between cards ("לפני שמתחילים", "התלמידים שלי"). */
export function SectionTitle({ children, id }: { children: ReactNode; id?: string }) {
  return <h2 className="pipo-section-title" id={id}>{children}</h2>
}
