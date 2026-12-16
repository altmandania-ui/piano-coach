import type { ReactNode } from 'react'
import Pipo, { type PipoMood } from './Pipo'

/** Pipo with a speech bubble: one short, friendly line about what to do next. */
export default function PipoSays({ mood, children }: { mood?: PipoMood; children: ReactNode }) {
  return (
    <div className="pipo-says">
      <Pipo mood={mood} size={72} />
      <p className="pipo-bubble" role="status">{children}</p>
    </div>
  )
}
