import { useEffect, useRef, useState } from 'react'
import { api, parseAnalysis, type Assignment, type PracticeSession, type Student } from '../api'
import AnalysisView from '../components/AnalysisView'

function micError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'אין הרשאה למיקרופון. אשרו גישה למיקרופון בדפדפן ונסו שוב.'
  if (name === 'NotFoundError') return 'לא נמצא מיקרופון. חברו מיקרופון ונסו שוב.'
  if (!navigator.mediaDevices) return 'הדפדפן לא מאפשר הקלטה בכתובת הזאת. בטלפון צריך לפתוח את האפליקציה בכתובת https.'
  return e instanceof Error ? e.message : String(e)
}

const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function StudentPractice() {
  const [students, setStudents] = useState<Student[]>([])
  const [studentId, setStudentId] = useState<number | null>(null)
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [assignmentId, setAssignmentId] = useState<number | null>(null)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [sending, setSending] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [result, setResult] = useState<PracticeSession | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  useEffect(() => {
    api.listStudents().then(setStudents).catch(fail)
    return () => window.clearInterval(timer.current)
  }, [])

  function chooseStudent(id: number | null) {
    setStudentId(id)
    setAssignments([])
    setAssignmentId(null)
    setResult(null)
    if (id) api.listAssignments(id).then(setAssignments).catch(fail)
  }

  async function start() {
    setError(null)
    setResult(null)
    setBlob(null)
    setAudioUrl(null)
    try {
      // Turn off voice processing: it's tuned for speech and distorts piano sound.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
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
      setSeconds(0)
      timer.current = window.setInterval(() => setSeconds((s) => s + 1), 1000)
      setRecording(true)
    } catch (e) {
      setError(micError(e))
    }
  }

  function stop() {
    recorder.current?.stop()
    window.clearInterval(timer.current)
    setRecording(false)
  }

  async function send() {
    if (!blob || !studentId) return
    setSending(true)
    setError(null)
    try {
      setResult(await api.uploadRecording(studentId, assignmentId, blob))
      setBlob(null)
    } catch (e) {
      fail(e)
    } finally {
      setSending(false)
    }
  }

  const assignment = assignments.find((a) => a.id === assignmentId)
  const analysis = result && parseAnalysis(result)

  return (
    <div className="practice">
      <section className="panel setup">
        <label className="field">
          <span>מי מנגן/ת?</span>
          <select value={studentId ?? ''} onChange={(e) => chooseStudent(Number(e.target.value) || null)}>
            <option value="">בחרו את השם שלכם</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {studentId && (
          <label className="field">
            <span>מה מתרגלים?</span>
            <select value={assignmentId ?? ''} onChange={(e) => setAssignmentId(Number(e.target.value) || null)}>
              <option value="">תרגול חופשי</option>
              {assignments.map((a) => <option key={a.id} value={a.id}>{a.piece_title}</option>)}
            </select>
          </label>
        )}
        {assignment?.notes && (
          <blockquote className="teacher-note">
            <span>הערת המורה</span>
            {assignment.notes}
          </blockquote>
        )}
      </section>

      <section className="recorder" aria-live="polite">
        <button
          className={`record-btn ${recording ? 'is-recording' : ''}`}
          onClick={recording ? stop : start}
          disabled={!studentId || sending}
          aria-label={recording ? 'עצירת ההקלטה' : 'התחלת הקלטה'}
        >
          <span className="record-icon" aria-hidden="true" />
        </button>
        <p className="recorder-status">
          {!studentId
            ? 'בחרו שם כדי להתחיל'
            : recording
              ? <>מקליט <span className="timer">{formatTime(seconds)}</span></>
              : blob
                ? 'אפשר להאזין לפני השליחה'
                : 'לחצו כדי להתחיל להקליט'}
        </p>
        {!recording && studentId && !blob && !result && (
          <p className="hint">הניחו את הטלפון ליד הפסנתר ונגנו מההתחלה.</p>
        )}

        {audioUrl && !recording && blob && (
          <div className="review">
            <audio controls src={audioUrl} />
            <div className="review-actions">
              <button className="btn primary" onClick={send} disabled={sending}>
                {sending ? 'מנתח את הנגינה…' : 'שליחה למורה'}
              </button>
              <button className="btn ghost" onClick={start} disabled={sending}>הקלטה מחדש</button>
            </div>
          </div>
        )}
      </section>

      {error && <p className="error" role="alert">{error}</p>}

      {result && (
        <section className="panel result">
          <h2>{result.status === 'analyzed' ? 'נשלח למורה' : 'ההקלטה נשמרה'}</h2>
          {analysis ? <AnalysisView analysis={analysis} /> : <p>{result.summary}</p>}
        </section>
      )}
    </div>
  )
}
