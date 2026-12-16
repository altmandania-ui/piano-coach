import ready from '../../assets/pipo-ui/avatar-01-ready.png'
import welcome from '../../assets/pipo-ui/avatar-02-welcome.png'
import listening from '../../assets/pipo-ui/avatar-03-listening.png'
import analyzing from '../../assets/pipo-ui/avatar-04-analyzing.png'
import determined from '../../assets/pipo-ui/avatar-05-determined.png'
import guide from '../../assets/pipo-ui/avatar-06-guide.png'
import explain from '../../assets/pipo-ui/avatar-07-explain.png'
import encourage from '../../assets/pipo-ui/avatar-08-encourage.png'
import paused from '../../assets/pipo-ui/avatar-09-paused.png'
import surprise from '../../assets/pipo-ui/avatar-10-surprise.png'
import wellDone from '../../assets/pipo-ui/avatar-11-well-done.png'
import assignment from '../../assets/pipo-ui/avatar-12-assignment.png'
import celebrate from '../../assets/pipo-ui/avatar-13-celebrate.png'
import sad from '../../assets/pipo-ui/avatar-14-sad.png'
import thankful from '../../assets/pipo-ui/avatar-15-thankful.png'
import dance from '../../assets/pipo-ui/avatar-16-dance.png'
import jump from '../../assets/pipo-ui/avatar-17-jump.png'
import bow from '../../assets/pipo-ui/avatar-18-bow.png'
import breathe from '../../assets/pipo-ui/avatar-19-breathe.png'
import conduct from '../../assets/pipo-ui/avatar-20-conduct.png'

/** The states of the Figma component "Pipo / Avatar", one pose each. */
const POSES = {
  ready, welcome, listening, analyzing, determined, guide, explain, encourage, paused, surprise,
  'well-done': wellDone, assignment, celebrate, sad, thankful, dance, jump, bow, breathe, conduct,
} as const

export type AvatarState = keyof typeof POSES

/**
 * Pipo in one of his 20 poses. `size` is the height of the Figma frame (132 there); the pose fills
 * 125/132 of it, standing on the bottom edge, like in the design.
 */
export default function Avatar({ state = 'ready', size = 132, className = '' }: { state?: AvatarState; size?: number; className?: string }) {
  return (
    <span className={`pipo-avatar ${className}`} style={{ blockSize: size, inlineSize: Math.round(size * 124 / 132) }} aria-hidden="true">
      <img src={POSES[state]} alt="" draggable={false} style={{ blockSize: Math.round(size * 125 / 132) }} />
    </span>
  )
}
