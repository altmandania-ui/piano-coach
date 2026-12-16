import { useEffect, useRef, useState } from 'react'
import { api, parseAnalysis, type Assignment, type PracticeSession, type Student } from '../api'
import AnalysisView from '../components/AnalysisView'

export default function StudentPractice() {
  const [students, setStudents] = useState<Student[]>([])
  const [studentId, setStudentId] = useState<number | null>(null)
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [assignmentId, setAssignmentId] = useState<number | null>(null)
  const [recording, setRecording] = useState(false)
  const [sending, setSending] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [result, setResult] = useState<PracticeSession | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  useEffect(() => {
    api.listStudents().then(setStudents).catch(fail)
  }, [])

  function chooseStudent(id: number | null) {
    setStudentId(id)
    setAssignments([])
    setAssignmentId(null)
    if (id) api.listAssignments(id).then(setAssignments).catch(fail)
  }

  async function start() {
    setError(null)
    setResult(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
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
    } catch (e) {
      fail(e)
    }
  }

  function stop() {
    recorder.current?.stop()
    setRecording(false)
  }

  async function send() {
    if (!blob || !studentId) return
    setSending(true)
    try {
      setResult(await api.uploadRecording(studentId, assignmentId, blob))
      setBlob(null)
    } catch (e) {
      fail(e)
    } finally {
      setSending(false)
    }
  }

  const analysis = result && parseAnalysis(result)

  return (
    <section className="narrow">
      <h2>Practice</h2>
      <div className="row">
        <label>
          I am:{' '}
          <select value={studentId ?? ''} onChange={(e) => chooseStudent(Number(e.target.value) || null)}>
            <option value="">Choose your name</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      </div>
      {studentId && (
        <div className="row">
          <label>
            Piece:{' '}
            <select value={assignmentId ?? ''} onChange={(e) => setAssignmentId(Number(e.target.value) || null)}>
              <option value="">Free practice</option>
              {assignments.map((a) => <option key={a.id} value={a.id}>{a.piece_title}</option>)}
            </select>
          </label>
        </div>
      )}
      {assignmentId && (() => {
        const a = assignments.find((x) => x.id === assignmentId)
        return a?.notes ? <p className="muted">Teacher's note: {a.notes}</p> : null
      })()}

      <div className="row">
        {!recording ? (
          <button onClick={start} disabled={!studentId || sending}>● Start recording</button>
        ) : (
          <button onClick={stop} className="danger">■ Stop</button>
        )}
      </div>

      {audioUrl && !recording && (
        <div className="row">
          <audio controls src={audioUrl} />
          {blob && (
            <button onClick={send} disabled={sending}>{sending ? 'Analysing…' : 'Send to my teacher'}</button>
          )}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <div className="card">
          {analysis ? <AnalysisView analysis={analysis} /> : <p>{result.summary}</p>}
        </div>
      )}
    </section>
  )
}
