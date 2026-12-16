import { useEffect, useRef, useState } from 'react'
import { api, type PracticeSession, type Student } from '../api'

export default function StudentPractice() {
  const [students, setStudents] = useState<Student[]>([])
  const [studentId, setStudentId] = useState<number | null>(null)
  const [recording, setRecording] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [result, setResult] = useState<PracticeSession | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)

  useEffect(() => {
    api.listStudents().then(setStudents).catch((e) => setError(String(e)))
  }, [])

  async function start() {
    setError(null)
    setResult(null)
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const chunks: Blob[] = []
    const rec = new MediaRecorder(stream)
    rec.ondataavailable = (e) => chunks.push(e.data)
    rec.onstop = () => {
      const b = new Blob(chunks, { type: rec.mimeType })
      setBlob(b)
      setAudioUrl(URL.createObjectURL(b))
      stream.getTracks().forEach((t) => t.stop())
    }
    rec.start()
    recorder.current = rec
    setRecording(true)
  }

  function stop() {
    recorder.current?.stop()
    setRecording(false)
  }

  async function send() {
    if (!blob || !studentId) return
    try {
      setResult(await api.uploadRecording(studentId, blob))
    } catch (e) {
      setError(String(e))
    }
  }

  return (
    <section className="narrow">
      <h2>Practice</h2>
      <label>
        I am:{' '}
        <select value={studentId ?? ''} onChange={(e) => setStudentId(Number(e.target.value) || null)}>
          <option value="">Choose your name</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </label>

      <div className="row">
        {!recording ? (
          <button onClick={start} disabled={!studentId}>● Start recording</button>
        ) : (
          <button onClick={stop} className="danger">■ Stop</button>
        )}
      </div>

      {audioUrl && (
        <div className="row">
          <audio controls src={audioUrl} />
          <button onClick={send}>Send to my teacher</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {result && <p className="card">{result.summary}</p>}
    </section>
  )
}
