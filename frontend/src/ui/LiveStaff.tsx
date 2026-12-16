import { useEffect, useRef } from 'react'

/** Five staff lines. While recording, the microphone signal is drawn across them as it is heard,
 *  so the student can see the phone is picking up the piano. */
export default function LiveStaff({ stream }: { stream: MediaStream | null }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return

    const styles = getComputedStyle(el)
    const lineColor = styles.getPropertyValue('--staff-line').trim() || 'rgba(255,255,255,.25)'
    const waveColor = styles.getPropertyValue('--staff-wave').trim() || '#fff'

    let audio: AudioContext | null = null
    let analyser: AnalyserNode | null = null
    let data: Uint8Array<ArrayBuffer> | null = null
    if (stream) {
      audio = new AudioContext()
      analyser = audio.createAnalyser()
      analyser.fftSize = 1024
      audio.createMediaStreamSource(stream).connect(analyser)
      data = new Uint8Array(analyser.fftSize)
    }

    let frame = 0
    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const w = el.clientWidth
      const h = el.clientHeight
      if (el.width !== w * dpr || el.height !== h * dpr) {
        el.width = w * dpr
        el.height = h * dpr
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const gap = h / 6
      ctx.strokeStyle = lineColor
      ctx.lineWidth = 1
      for (let i = 1; i <= 5; i++) {
        const y = Math.round(gap * i) + 0.5
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
        ctx.stroke()
      }

      if (analyser && data) {
        analyser.getByteTimeDomainData(data)
        ctx.strokeStyle = waveColor
        ctx.lineWidth = 2
        ctx.lineJoin = 'round'
        ctx.beginPath()
        const step = w / data.length
        for (let i = 0; i < data.length; i++) {
          // Amplify quiet signals so soft playing still moves the line.
          const v = Math.max(-1, Math.min(1, ((data[i] - 128) / 128) * 2.5))
          // Silence rests in a space between two staff lines, not on a line, so the signal stays visible.
          const y = gap * 3.5 + v * (h * 0.42)
          if (i === 0) ctx.moveTo(0, y)
          else ctx.lineTo(i * step, y)
        }
        ctx.stroke()
        frame = requestAnimationFrame(draw)
      }
    }
    draw()
    const onResize = () => { if (!analyser) draw() }
    window.addEventListener('resize', onResize)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      audio?.close()
    }
  }, [stream])

  return <canvas ref={canvas} className="live-staff" aria-hidden="true" />
}
