import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import chevron from '../../assets/pipo-ui/chevron.svg'

type ButtonProps = {
  /** primary: dark pill; secondary: lavender pill; quiet: grey pill; text: a link-like line. */
  variant?: 'primary' | 'secondary' | 'quiet' | 'text'
  to?: string
  onClick?: () => void
  disabled?: boolean
  type?: 'button' | 'submit'
  children: ReactNode
}

/** "Pipo / Button": a 62px pill, full width. Renders a link when it navigates, a button otherwise. */
export function PipoButton({ variant = 'primary', to, onClick, disabled, type = 'button', children }: ButtonProps) {
  const cls = `pipo-btn is-${variant}`
  if (to && !disabled) return <Link className={cls} to={to} onClick={onClick}>{children}</Link>
  return <button className={cls} type={type} onClick={onClick} disabled={disabled}>{children}</button>
}

/** "Pipo / Back": the round 48px button. In RTL the chevron points to the start edge, which is "back". */
export function BackButton({ to, label = 'חזרה' }: { to?: string; label?: string }) {
  const navigate = useNavigate()
  const icon = <img src={chevron} width={24} height={24} alt="" />
  if (to) return <Link className="pipo-back" to={to} aria-label={label}>{icon}</Link>
  return <button className="pipo-back" type="button" aria-label={label} onClick={() => navigate(-1)}>{icon}</button>
}

/** The round chevron pointing forward (into a row's details). */
export function ForwardMark() {
  return <span className="pipo-back is-forward" aria-hidden="true"><img src={chevron} width={24} height={24} alt="" /></span>
}

/** "Pipo / Header": the screen title, centred, with an optional back button. */
export function ScreenHeader({ title, back, backTo }: { title: string; back?: boolean; backTo?: string }) {
  return (
    <header className="pipo-header">
      {(back || backTo) && <BackButton to={backTo} />}
      <h1>{title}</h1>
    </header>
  )
}

/** "Pipo / Choice": one of a pair of options, as a radio button. */
export function Choice({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={selected} className="pipo-choice" onClick={onSelect}>
      {children}
    </button>
  )
}

export type RecorderState = 'start' | 'stop' | 'waiting'

/** "Pipo / Recorder": the big round record button: a red dot to start, a red square to stop, sound bars while Pipo listens. */
export function Recorder({ state, label, onClick, disabled }: { state: RecorderState; label: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <div className="pipo-recorder-wrap">
      <button type="button" className={`pipo-recorder is-${state}`} onClick={onClick} disabled={disabled || state === 'waiting'}
        aria-label={label} aria-busy={state === 'waiting' || undefined}>
        {state === 'waiting'
          ? <span className="pipo-wait" aria-hidden="true"><i /><i /><i /><i /><i /></span>
          : <span className="pipo-rec-mark" aria-hidden="true" />}
      </button>
      <p className="pipo-recorder-label" aria-hidden="true">{label}</p>
    </div>
  )
}
