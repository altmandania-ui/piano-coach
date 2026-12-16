import { useEffect, useRef, useState } from 'react'

function micError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'אין הרשאה למיקרופון. אשרו גישה למיקרופון בדפדפן ונסו שוב.'
  if (name === 'NotFoundError') return 'לא נמצא מיקרופון. חברו מיקרופון ונסו שוב.'
  if (!navigator.mediaDevices) return 'הדפדפן לא מאפשר הקלטה בכתובת הזאת. בטלפון צריך לפתוח את האפליקציה בכתובת https.'
  return e instanceof Error ? e.message : String(e)
}

type WakeLock = { release: () => Promise<void> }

/** Microphone recording for long takes (a whole lesson): a timer, and the screen kept awake while recording. */
export function useRecorder(onDone: (audio: Blob) => void) {
  const [recording, setRecording] = useState(false)
  const [paused, setPaused] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const wake = useRef<WakeLock | null>(null)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone })

  useEffect(() => () => {
    window.clearInterval(timer.current)
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop()
    wake.current?.release().catch(() => {})
  }, [])

  async function start() {
    setError(null)
    try {
      // Voice processing is tuned for speech and distorts piano sound, so it stays off.
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
      const chunks: Blob[] = []
      const rec = new MediaRecorder(s)
      rec.ondataavailable = (e) => chunks.push(e.data)
      rec.onstop = () => {
        s.getTracks().forEach((t) => t.stop())
        setStream(null)
        done.current(new Blob(chunks, { type: rec.mimeType }))
      }
      rec.start(10_000) // flush every 10 s, so a long lesson isn't one giant buffer at the end
      recorder.current = rec
      setStream(s)
      setSeconds(0)
      setPaused(false)
      timer.current = window.setInterval(() => setSeconds((n) => n + 1), 1000)
      setRecording(true)
      const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLock> } }
      wake.current = (await nav.wakeLock?.request('screen').catch(() => null)) ?? null
    } catch (e) {
      setError(micError(e))
    }
  }

  function stop() {
    recorder.current?.stop()
    window.clearInterval(timer.current)
    wake.current?.release().catch(() => {})
    wake.current = null
    setRecording(false)
    setPaused(false)
  }

  /** Hold the take: the clock stops and nothing is recorded until `resume`. */
  function pause() {
    if (recorder.current?.state !== 'recording') return
    recorder.current.pause()
    window.clearInterval(timer.current)
    setPaused(true)
  }

  function resume() {
    if (recorder.current?.state !== 'paused') return
    recorder.current.resume()
    timer.current = window.setInterval(() => setSeconds((n) => n + 1), 1000)
    setPaused(false)
  }

  return { recording, paused, seconds, stream, error, start, stop, pause, resume }
}

export const formatDuration = (s: number) =>
  s >= 3600
    ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
    : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
