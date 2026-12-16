/* Pieces of the Figma "Pipo / Recording components" sheet, shared by the recording flow and the reports. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import backChevron from '../../assets/figma/back-chevron.svg'
import pipo from '../../assets/figma/pipo-wave.png'

export function RecHeader({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <header className="rec-header">
      {onBack && (
        <button type="button" className="rec-back" onClick={onBack} aria-label="חזרה">
          <img src={backChevron} width={24} height={24} alt="" />
        </button>
      )}
      <h1>{title}</h1>
    </header>
  )
}

/** The big coloured card with Pipo: the task, "I'm listening", "well done"… */
export function PipoCard({ tone = 'lilac', eyebrow, title, line }: {
  tone?: 'lilac' | 'butter' | 'mint'; eyebrow?: ReactNode; title: ReactNode; line?: ReactNode
}) {
  return (
    <section className={`rec-card is-${tone}`}>
      <img className="rec-card-pipo" src={pipo} width={124} height={131} alt="" draggable={false} />
      <div>
        {eyebrow && <p className="rec-card-eyebrow">{eyebrow}</p>}
        <h2 className="rec-card-title">{title}</h2>
        {line && <p className="rec-card-line">{line}</p>}
      </div>
    </section>
  )
}

export function Instruction({ n, title, hint }: { n: number; title: string; hint: string }) {
  return (
    <li className="rec-instruction">
      <span className="rec-num" aria-hidden="true">{n}</span>
      <div><strong>{title}</strong><span>{hint}</span></div>
    </li>
  )
}

export function Metric({ label, value, tone = 'lilac' }: { label: string; value: ReactNode; tone?: 'lilac' | 'butter' }) {
  return (
    <div className={`rec-metric is-${tone}`}>
      <span>{label}</span>
      <b dir="ltr">{value}</b>
    </div>
  )
}

export function Feedback({ title, children, tone = 'white' }: { title: string; children: ReactNode; tone?: 'white' | 'mint' | 'cream' | 'lilac' }) {
  return (
    <section className={`rec-feedback is-${tone}`}>
      <h2>{title}</h2>
      <p>{children}</p>
    </section>
  )
}

export function RecButton({ kind = 'primary', ...props }: { kind?: 'primary' | 'secondary' | 'quiet' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={`rec-btn is-${kind} ${props.className ?? ''}`} />
}

/** The round record button: a red dot to start, a red square to stop, purple bars while Pipo listens back. */
export function RecorderButton({ state, ...props }: { state: 'start' | 'stop' | 'waiting' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  if (state === 'waiting') {
    return (
      <div className="rec-recorder is-waiting" role="img" aria-label="מנתח">
        {[16, 34, 54, 34, 16].map((h, i) => <span key={i} style={{ blockSize: h }} />)}
      </div>
    )
  }
  return <button type="button" {...props} className={`rec-recorder is-${state}`}><span aria-hidden="true" /></button>
}

const SAMPLES = 49

/** The live sound bars of the dark "session" card: the newest sample on the left, every eighth in yellow. */
export function AudioLevel({ stream, paused }: { stream: MediaStream | null; paused: boolean }) {
  const [levels, setLevels] = useState<number[]>(() => Array(SAMPLES).fill(0.06))
  const pausedRef = useRef(paused)
  useEffect(() => { pausedRef.current = paused }, [paused])

  useEffect(() => {
    if (!stream) return
    const ctx = new AudioContext()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    ctx.createMediaStreamSource(stream).connect(analyser)
    const data = new Float32Array(analyser.fftSize)
    const timer = window.setInterval(() => {
      if (pausedRef.current) return
      analyser.getFloatTimeDomainData(data)
      let sum = 0
      for (const v of data) sum += v * v
      const level = Math.min(1, Math.sqrt(sum / data.length) * 6)
      setLevels((prev) => [Math.max(0.06, level), ...prev.slice(0, SAMPLES - 1)])
    }, 90)
    return () => {
      window.clearInterval(timer)
      ctx.close().catch(() => undefined)
    }
  }, [stream])

  return (
    <div className={`rec-level ${paused ? 'is-paused' : ''}`} aria-hidden="true">
      {levels.map((l, i) => <span key={i} className={i % 8 === 0 ? 'is-beat' : ''} style={{ blockSize: `${Math.round(6 + l * 72)}px` }} />)}
    </div>
  )
}

export function BarTempo({ bpm, slow }: { bpm: number[]; slow: number[] }) {
  const max = Math.max(...bpm, 1)
  return (
    <section className="rec-tempo" aria-labelledby="tempo-title">
      <div className="rec-tempo-head"><h2 id="tempo-title">קצב לפי תיבה</h2><span>BPM</span></div>
      <ol className="rec-tempo-bars">
        {bpm.map((b, i) => (
          <li key={i} className={slow.includes(i + 1) ? 'is-slow' : ''} aria-label={`תיבה ${i + 1}: ${Math.round(b)} פעימות בדקה`}>
            <b>{Math.round(b)}</b>
            <span className="rec-tempo-col" style={{ blockSize: `${Math.round(12 + (b / max) * 48)}px` }} />
            <small>תיבה {i + 1}</small>
          </li>
        ))}
      </ol>
    </section>
  )
}
