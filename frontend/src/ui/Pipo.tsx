/** Pipo, the app's penguin: black and white like the keys, in a pianist's tuxedo with a red bow tie.
 *  Moods: happy (default), cheer (eyes smiling, flipper up), think (looking aside). */
export type PipoMood = 'happy' | 'cheer' | 'think'

export default function Pipo({ mood = 'happy', size = 64, className = '' }: { mood?: PipoMood; size?: number; className?: string }) {
  const lookX = mood === 'think' ? -1.6 : 0
  return (
    <svg className={`pipo ${className}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {/* feet */}
      <ellipse cx="24" cy="60" rx="6" ry="2.6" fill="#E89A3C" />
      <ellipse cx="40" cy="60" rx="6" ry="2.6" fill="#E89A3C" />
      {/* flippers: the right one waves when cheering */}
      <ellipse cx="12" cy="40" rx="4.5" ry="11" fill="#18243A" transform="rotate(18 12 40)" />
      {mood === 'cheer'
        ? <ellipse cx="53" cy="24" rx="4.5" ry="11" fill="#18243A" transform="rotate(-140 53 24)" />
        : <ellipse cx="52" cy="40" rx="4.5" ry="11" fill="#18243A" transform="rotate(-18 52 40)" />}
      {/* body and the white shirt front, with three keys at the hem */}
      <ellipse cx="32" cy="35" rx="20" ry="24" fill="#18243A" />
      <ellipse cx="32" cy="41" rx="13" ry="16" fill="#FFFFFF" />
      <g fill="#18243A">
        <rect x="26.5" y="49" width="2.4" height="5" rx="0.8" />
        <rect x="31" y="49" width="2.4" height="5" rx="0.8" />
        <rect x="35.5" y="49" width="2.4" height="5" rx="0.8" />
      </g>
      {/* face */}
      <circle cx="26" cy="22" r="7.5" fill="#FFFFFF" />
      <circle cx="38" cy="22" r="7.5" fill="#FFFFFF" />
      {mood === 'cheer' ? (
        <g fill="none" stroke="#18243A" strokeWidth="2.2" strokeLinecap="round">
          <path d="M22.5 23c1.2-2.4 4.8-2.4 6 0" />
          <path d="M35 23c1.2-2.4 4.8-2.4 6 0" />
        </g>
      ) : (
        <g>
          <circle cx={27 + lookX} cy="22.5" r="2.8" fill="#18243A" />
          <circle cx={37 + lookX} cy="22.5" r="2.8" fill="#18243A" />
          <circle cx={27.9 + lookX} cy="21.5" r="0.9" fill="#FFFFFF" />
          <circle cx={37.9 + lookX} cy="21.5" r="0.9" fill="#FFFFFF" />
        </g>
      )}
      <ellipse cx="22" cy="27.5" rx="2.4" ry="1.4" fill="#F4A7B0" opacity="0.8" />
      <ellipse cx="42" cy="27.5" rx="2.4" ry="1.4" fill="#F4A7B0" opacity="0.8" />
      <path d="M29 27.5 L35 27.5 L32 31.5 Z" fill="#E89A3C" stroke="#E89A3C" strokeWidth="1.2" strokeLinejoin="round" />
      {/* the bow tie */}
      <path d="M32 35.5 L25.5 32 L25.5 39 Z M32 35.5 L38.5 32 L38.5 39 Z" fill="#C2303B" />
      <circle cx="32" cy="35.5" r="1.8" fill="#9E2530" />
    </svg>
  )
}
