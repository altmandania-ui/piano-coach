import { useState } from 'react'
import type { ScoreNote, ScoreNotes } from '../../api/client'
import pipoWave from '../../assets/figma/pipo-wave.png'
import backChevron from '../../assets/figma/back-chevron.svg'
import nextArrow from '../../assets/figma/next-arrow.svg'
import noteFilled from '../../assets/figma/notehead-filled.svg'
import noteOpen from '../../assets/figma/notehead-open.svg'

/* ---------- music helpers ---------- */
const NAMES = ['דו', 'דו#', 'רה', 'רה#', 'מי', 'פה', 'פה#', 'סול', 'סול#', 'לה', 'לה#', 'סי']
const STEP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6] // pitch class -> line/space step (C=0 … B=6)
const diatonic = (p: number) => Math.floor(p / 12) * 7 + STEP[p % 12]
const noteName = (p: number) => NAMES[p % 12]
const WHITE_KEYS = ['דו', 'רה', 'מי', 'פה', 'סול', 'לה', 'סי']

type Hand = 'right' | 'left'
type Step = { hand: Hand; fromBar: number; toBar: number; bars: ScoreNote[][]; title: string; tip: string; finger: number | null }

const TIPS = ['נגן בקצב קבוע', 'נגן לאט ובשקט', 'שים לב למעברים']
const fingerText = (f: number) => (f === 1 ? 'האגודל' : `אצבע ${f}`)

/** Splits the score into short steps: two bars at a time, right hand first, then the left. */
function buildSteps(score: ScoreNotes): Step[] {
  const steps: Step[] = []
  for (const hand of ['right', 'left'] as Hand[]) {
    const all = score.bars.flatMap((b) => b[hand])
    if (all.length === 0) continue
    const low = Math.min(...all.map((n) => diatonic(n.pitch)))
    const high = Math.max(...all.map((n) => diatonic(n.pitch)))
    let count = 0
    for (let i = 0; i < score.bars.length; i += 2) {
      const chunk = score.bars.slice(i, i + 2)
      const bars = chunk.map((b) => b[hand])
      const first = bars.flat()[0]
      if (!first) continue
      // Five-finger position: the right thumb on the lowest note, the left thumb on the highest.
      const f = hand === 'right' ? diatonic(first.pitch) - low + 1 : high - diatonic(first.pitch) + 1
      const finger = f >= 1 && f <= 5 ? f : null
      steps.push({
        hand, bars, finger,
        fromBar: chunk[0].bar, toBar: chunk[chunk.length - 1].bar,
        title: count === 0 ? (hand === 'right' ? 'נגן ביד ימין' : 'נגן ביד שמאל') : TIPS[(count - 1) % TIPS.length],
        tip: `התחל ב${noteName(first.pitch)}${finger ? ` עם ${fingerText(finger)}` : ''}`,
      })
      count += 1
    }
  }
  return steps
}

/* ---------- the staff (music runs left to right) ---------- */
function Staff({ bars, hand }: { bars: ScoreNote[][]; hand: Hand }) {
  const W = 350
  const lineY = [24, 34, 44, 54, 64]
  const bottom = hand === 'right' ? diatonic(64) : diatonic(43) // E4 on treble, G2 on bass
  const yOf = (p: number) => 64 - 5 * (diatonic(p) - bottom)
  const start = 62
  const barW = (W - start) / bars.length
  return (
    <svg className="guide-staff" viewBox={`0 0 ${W} 130`} role="img"
      aria-label={bars.map((b) => b.map((n) => noteName(n.pitch)).join(' ')).join(' | ')} direction="ltr">
      {lineY.map((y) => <rect key={y} x={0} y={y} width={W} height={1.25} fill="#938EA2" />)}
      <rect x={0} y={24} width={1.5} height={41} fill="#241F33" />
      {bars.map((_, i) => <rect key={i} x={start + barW * (i + 1) - 1.5} y={24} width={1.5} height={41} fill="#241F33" />)}
      <text x={22} y={hand === 'right' ? 76 : 58} textAnchor="middle" fontSize={hand === 'right' ? 66 : 42} fill="#241F33">{hand === 'right' ? '𝄞' : '𝄢'}</text>
      <text x={48} y={40} textAnchor="middle" fontSize={17} fontWeight={700} fill="#241F33">4</text>
      <text x={48} y={60} textAnchor="middle" fontSize={17} fontWeight={700} fill="#241F33">4</text>
      {bars.map((notes, bi) => {
        const total = Math.max(4, notes.reduce((s, n) => s + n.beats, 0))
        let beat = 0
        return notes.map((n, ni) => {
          const x = start + barW * bi + 14 + (beat / total) * (barW - 24)
          beat += n.beats
          const y = yOf(n.pitch)
          const d = diatonic(n.pitch) - bottom
          const up = d < 4
          const open = n.beats >= 2
          const ledgers: number[] = []
          for (let s = -2; s >= d; s -= 2) ledgers.push(64 - 5 * s)
          for (let s = 10; s <= d; s += 2) ledgers.push(64 - 5 * s)
          const isFirst = bi === 0 && ni === 0
          return (
            <g key={`${bi}-${ni}`}>
              {isFirst && <rect x={x - 9} y={7} width={32} height={119} rx={15} fill="#FFDC7B" opacity={0.52} />}
              {ledgers.map((ly) => <rect key={ly} x={x - 3} y={ly} width={20} height={1.4} fill="#241F33" />)}
              <image href={open ? noteOpen : noteFilled} x={x} y={y - 4.5} width={13} height={9} transform={`rotate(-20 ${x + 6.5} ${y})`} />
              {n.beats < 4 && <rect x={up ? x + 11.5 : x} y={up ? y - 34 : y} width={1.9} height={34} fill="#241F33" />}
              {NAMES[n.pitch % 12].includes('#') && <text x={x - 8} y={y + 5} fontSize={14} fill="#241F33">♯</text>}
              <text x={x + 7} y={108} textAnchor="middle" fontSize={14} fontWeight={600} fill="#514098">{noteName(n.pitch).replace('#', '')}</text>
            </g>
          )
        })
      })}
    </svg>
  )
}

/** The seven white keys, דו to סי, with the starting note lit. */
function Keyboard({ start }: { start: number }) {
  const lit = WHITE_KEYS.indexOf(NAMES[start % 12].replace('#', ''))
  return (
    <div className="guide-keys" dir="ltr" aria-hidden="true">
      {WHITE_KEYS.map((k, i) => <span key={k} className={`guide-key ${i === lit ? 'is-lit' : ''}`}>{k}</span>)}
      {[0, 1, 3, 4, 5].map((i) => <span key={`b${i}`} className="guide-black" style={{ left: `${35 + i * 50}px` }} />)}
    </div>
  )
}

/* ---------- the guide ---------- */
type Props = {
  pieceTitle: string
  score: ScoreNotes
  firstName: string
  nextLesson: string | null
  onExit: () => void
  onRecord: () => void
}

/** Step-by-step practice of one piece (Figma "Pipo 02–04"): two bars at a time, then a well-done screen. */
export default function GuidedPractice({ pieceTitle, score, firstName, nextLesson, onExit, onRecord }: Props) {
  const [steps] = useState(() => buildSteps(score))
  const [index, setIndex] = useState(0)
  const done = index >= steps.length

  if (done || steps.length === 0) {
    const used = new Set(steps.map((s) => s.hand))
    const hands = used.size === 2 ? 'יד ימין ויד שמאל' : used.has('left') ? 'יד שמאל' : 'יד ימין'
    return (
      <div className="guide guide-done">
        <img className="guide-done-pipo pipo is-happy" src={pipoWave} width={170} height={180} alt="" />
        <h1>כל הכבוד, {firstName}!</h1>
        <p className="guide-done-sub">סיימת לתרגל את {pieceTitle}</p>
        <section className="guide-recap">
          <h2>מה ניגנת היום?</h2>
          <p>{hands} · {score.bars.length} תיבות</p>
          {nextLesson && <><hr /><p>{nextLesson}</p></>}
        </section>
        <div className="guide-actions">
          <button type="button" className="guide-btn is-soft" onClick={() => setIndex(0)}>לנגן שוב</button>
          <button type="button" className="guide-btn is-soft" onClick={onRecord}>להקליט ולשלוח למורה</button>
          <button type="button" className="guide-btn is-dark" onClick={onExit}>חזרה לתרגילים</button>
        </div>
      </div>
    )
  }

  const step = steps[index]
  const first = step.bars.flat()[0]
  const last = index === steps.length - 1
  return (
    <div className="guide">
      <header className="guide-head">
        <button type="button" className="guide-back" onClick={() => (index === 0 ? onExit() : setIndex(index - 1))} aria-label="חזרה">
          <img src={backChevron} width={24} height={24} alt="" />
        </button>
        <h1>{pieceTitle}</h1>
        <span className="guide-count" dir="ltr" aria-label={`חלק ${index + 1} מתוך ${steps.length}`}>{index + 1} / {steps.length}</span>
      </header>
      <div className="guide-progress" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={index + 1}>
        <span style={{ inlineSize: `${((index + 1) / steps.length) * 100}%` }} />
      </div>

      <section className="guide-ask">
        <img src={pipoWave} width={108} height={114} alt="" />
        <p className="guide-ask-who">פיפו מבקש</p>
        <h2>{step.title}</h2>
        <p>{step.tip}</p>
      </section>

      <section className="guide-sheet">
        <div className="guide-sheet-head">
          <h2>{step.fromBar === step.toBar ? `תיבה ${step.fromBar}` : `תיבות ${step.fromBar} עד ${step.toBar}`}</h2>
          <span className="guide-tempo" dir="ltr">{score.tempo_bpm} BPM</span>
        </div>
        <Staff bars={step.bars} hand={step.hand} />
      </section>

      <section className="guide-start">
        <div className="guide-start-head">
          <h2>איפה מתחילים?</h2>
          {step.finger && <span>{step.finger === 1 ? 'אגודל' : `אצבע ${step.finger}`}</span>}
        </div>
        <Keyboard start={first.pitch} />
      </section>

      <button type="button" className="guide-next" onClick={() => { setIndex(index + 1); window.scrollTo({ top: 0 }) }}>
        {last ? 'סיימתי לנגן' : 'ניגנתי, לחלק הבא'}
        <span className="guide-next-arrow"><img src={nextArrow} width={24} height={24} alt="" /></span>
      </button>
      <button type="button" className="guide-exit" onClick={onExit}>חזרה לתרגילים</button>
    </div>
  )
}
