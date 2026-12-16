import pipoFront from '../assets/pipo/pipo-front.webp'

/** Pipo, the app's penguin: the 3D character from docs/pipo-character-sheet.jpg (front view, cut out).
 *  The picture has one expression, so moods are shown as movement: cheer hops, think tilts. */
export type PipoMood = 'happy' | 'cheer' | 'think'

export default function Pipo({ mood = 'happy', size = 64, className = '' }: { mood?: PipoMood; size?: number; className?: string }) {
  return (
    <img className={`pipo is-${mood} ${className}`} src={pipoFront} width={size} height={size} alt="" draggable={false} />
  )
}
