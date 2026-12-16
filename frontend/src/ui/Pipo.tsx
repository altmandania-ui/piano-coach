/** Pipo, the app's penguin, drawn flat from the character sheet in docs/pipo-character-sheet.jpg:
 *  soft purple fur, a cream face, a tuft on top, and a piano keyboard on his belly (3 white keys, 2 purple).
 *  Moods: happy (default), cheer (smiling eyes, flipper waving), think (looking aside). */
export type PipoMood = 'happy' | 'cheer' | 'think'

const FUR = '#7B76CC'
const FUR_DARK = '#6660B8'
const CREAM = '#F6EBDA'
const KEY_LINE = '#DCCAB0'
const PURPLE_KEY = '#5A4DA6'
const FEET = '#4A3E8C'
const BEAK = '#F2A262'
const EYE = '#17151F'

export default function Pipo({ mood = 'happy', size = 64, className = '' }: { mood?: PipoMood; size?: number; className?: string }) {
  const look = mood === 'think' ? -1.4 : 0
  return (
    <svg className={`pipo ${className}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {/* feet */}
      <ellipse cx="24.5" cy="60" rx="6.5" ry="3" fill={FEET} />
      <ellipse cx="39.5" cy="60" rx="6.5" ry="3" fill={FEET} />
      {/* flippers: the right one waves, as on the character sheet */}
      <ellipse cx="12" cy="41" rx="4.6" ry="9.5" fill={FUR_DARK} transform="rotate(35 12 41)" />
      {mood === 'think'
        ? <ellipse cx="52" cy="41" rx="4.6" ry="9.5" fill={FUR_DARK} transform="rotate(-35 52 41)" />
        : <ellipse cx="52.5" cy="25" rx="4.6" ry="9.5" fill={FUR_DARK} transform="rotate(18 52.5 25)" />}
      {/* body and the tuft on top */}
      <path d="M28.5 15.5c-1.6-4.6 1.6-8.6 5.4-7.4-1.4 1.6-.9 3.4.6 3.6 1.7-1.9 5-1.3 5.2 1.4" fill={FUR} />
      <ellipse cx="32" cy="36" rx="20.5" ry="23" fill={FUR} />
      {/* face */}
      <circle cx="25.5" cy="25" r="8.6" fill={CREAM} />
      <circle cx="38.5" cy="25" r="8.6" fill={CREAM} />
      <ellipse cx="32" cy="29.5" rx="10.5" ry="6" fill={CREAM} />
      {mood === 'cheer' ? (
        <g fill="none" stroke={EYE} strokeWidth="2.2" strokeLinecap="round">
          <path d="M22.8 25.2c1.3-2.6 5.1-2.6 6.4 0" />
          <path d="M34.8 25.2c1.3-2.6 5.1-2.6 6.4 0" />
        </g>
      ) : (
        <g>
          <circle cx={26.3 + look} cy="24.6" r="4.3" fill={EYE} />
          <circle cx={37.7 + look} cy="24.6" r="4.3" fill={EYE} />
          <circle cx={27.7 + look} cy="23" r="1.5" fill="#fff" />
          <circle cx={39.1 + look} cy="23" r="1.5" fill="#fff" />
          <circle cx={25.4 + look} cy="26.4" r="0.6" fill="#fff" />
          <circle cx={36.8 + look} cy="26.4" r="0.6" fill="#fff" />
        </g>
      )}
      {mood !== 'think' && <ellipse cx="32" cy="32.4" rx="2" ry="1.6" fill="#E46F86" />}
      <path d="M28.8 29.6q3.2-2.2 6.4 0q-3.2 2.2-6.4 0z" fill={BEAK} stroke={BEAK} strokeWidth="1" strokeLinejoin="round" />
      {/* the keyboard belly */}
      <rect x="21.5" y="37" width="21" height="17" rx="7.5" fill={CREAM} />
      <path d="M28.5 45v8.6M35.5 45v8.6" stroke={KEY_LINE} strokeWidth="0.9" strokeLinecap="round" />
      <rect x="27" y="38.6" width="3" height="7.6" rx="1.2" fill={PURPLE_KEY} />
      <rect x="34" y="38.6" width="3" height="7.6" rx="1.2" fill={PURPLE_KEY} />
    </svg>
  )
}
