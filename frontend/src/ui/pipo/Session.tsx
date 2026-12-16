import { useEffect, useRef, useState } from 'react'
import { formatClock as clock } from './format'

const SAMPLES = 49 // bars in the Figma "Audio level"
const RESTING = Array.from({ length: SAMPLES }, (_, i) => 6 + ((i * 37) % 11)) // a quiet, uneven line before sound arrives

/** Live loudness of the microphone, as the last 49 levels (6–78px), updated ~15 times a second. */
function useLevels(stream: MediaStream | null, frozen: boolean): number[] {
  const [levels, setLevels] = useState<number[]>(RESTING)
  const frozenRef = useRef(frozen)
  useEffect(() => { frozenRef.current = frozen })

  useEffect(() => {
    if (!stream) return
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 512
    ctx.createMediaStreamSource(stream).connect(analyser)
    const buf = new Uint8Array(analyser.fftSize)
    let raf = 0
    let last = 0
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick)
      if (t - last < 66 || frozenRef.current) return
      last = t
      analyser.getByteTimeDomainData(buf)
      let sum = 0
      for (const v of buf) sum += (v - 128) ** 2
      const rms = Math.sqrt(sum / buf.length) / 128
      const h = Math.round(6 + Math.min(1, rms * 4) * 72)
      setLevels((prev) => [...prev.slice(1), h])
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ctx.close().catch(() => undefined)
    }
  }, [stream])
  return levels
}

/** "Pipo / Audio level": a dark strip of lilac bars, every eighth one yellow. */
export function AudioLevel({ levels, dim }: { levels: number[]; dim?: boolean }) {
  return (
    <div className={`pipo-level ${dim ? 'is-dim' : ''}`} dir="ltr" aria-hidden="true">
      {levels.map((h, i) => <i key={i} className={i % 8 === 0 ? 'is-accent' : ''} style={{ blockSize: h }} />)}
    </div>
  )
}

/** "Pipo / Session": the dark recording panel: status, a big clock and the live audio level. */
export function Session({ status, seconds, stream, paused }: { status: string; seconds: number; stream: MediaStream | null; paused?: boolean }) {
  const levels = useLevels(stream, Boolean(paused))
  return (
    <section className="pipo-session" aria-label="הקלטה">
      <p className="pipo-session-status" role="status">{status}</p>
      <p className="pipo-session-clock" role="timer" dir="ltr">{clock(seconds)}</p>
      <AudioLevel levels={levels} dim={paused} />
    </section>
  )
}
