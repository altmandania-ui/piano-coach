import { useEffect, useRef, useState } from 'react'
import { api, parseAnalysis, type Assignment, type HomeworkTask, type PracticeSession } from '../api'
import HomeworkList from '../components/HomeworkList'
import { useAuth } from '../useAuth'
import AnalysisView from '../components/AnalysisView'
import LiveStaff from '../components/LiveStaff'

function micError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'אין הרשאה למיקרופון. אשרו גישה למיקרופון בדפדפן ונסו שוב.'
  if (name === 'NotFoundError') return 'לא נמצא מיקרופון. חברו מיקרופון ונסו שוב.'
  if (!navigator.mediaDevices) return 'הדפדפן לא מאפשר הקלטה בכתובת הזאת. בטלפון צריך לפתוח את האפליקציה בכתובת https.'
  return e instanceof Error ? e.message : String(e)
}

const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function StudentPractice() {
  const { user } = useAuth()
  const studentId = user?.students[0]?.id ?? null
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [assignmentId, setAssignmentId] = useState<number | null>(null)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [sending, setSending] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [result, setResult] = useState<PracticeSession | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [homework, setHomework] = useState<HomeworkTask[]>([])
  const [drillNote, setDrillNote] = useState<string | null>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  useEffect(() => {
    if (studentId) {
      api.listAssignments(studentId).then(setAssignments).catch(fail)
      api.listHomework(studentId).then(setHomework).catch(fail)
    }
    return () => window.clearInterval(timer.current)
  }, [studentId])

  async function start() {
    setError(null)
    setResult(null)
    setDrillNote(null)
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
        setStream(null)
      }
      rec.start()
      recorder.current = rec
      setStream(stream)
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

  async function rep(t: HomeworkTask, delta: number) {
    try {
      const updated = await api.updateHomework(t.id, { done_reps: Math.max(0, t.done_reps + delta) })
      setHomework((prev) => prev.map((x) => (x.id === t.id ? updated : x)))
    } catch (e) {
      fail(e)
    }
  }

  async function drill() {
    if (!result) return
    try {
      const task = await api.drillFromRecording(result.id)
      setHomework((prev) => [task, ...prev])
      setDrillNote(`נוסף לשיעורי הבית: ${task.title}`)
    } catch (e) {
      fail(e)
    }
  }

  const openHomework = homework.filter((h) => !h.completed)
  const assignment = assignments.find((a) => a.id === assignmentId)
  const analysis = result && parseAnalysis(result)

  return (
    <div className="practice">
      <h2 className="greeting">שלום {user?.name}</h2>

      {openHomework.length > 0 && (
        <section className="panel today">
          <h3>מה מתרגלים היום</h3>
          <HomeworkList tasks={openHomework} onRep={rep} />
        </section>
      )}

      <section className={`stand ${recording ? 'is-live' : ''}`} aria-labelledby="stand-title">
        <h3 id="stand-title" className="stand-title">הקלטת תרגול</h3>
        {studentId && (
          <label className="field">
            <span>מה מנגנים?</span>
            <select value={assignmentId ?? ''} onChange={(e) => setAssignmentId(Number(e.target.value) || null)} disabled={recording}>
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

        <div className="recorder" aria-live="polite">
          <div className="record-stage">
            <LiveStaff stream={stream} />
            <button
              className={`record-btn ${recording ? 'is-recording' : ''}`}
              onClick={recording ? stop : start}
              disabled={!studentId || sending}
              aria-label={recording ? 'עצירת ההקלטה' : 'התחלת הקלטה'}
            >
              <span className="record-icon" aria-hidden="true" />
            </button>
          </div>
          <p className="recorder-status">
            {!studentId
              ? 'החשבון לא מקושר לתלמיד/ה'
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
        </div>
      </section>

      {error && <p className="error" role="alert">{error}</p>}

      {result && (
        <section className="panel result">
          <h2>{result.status === 'analyzed' ? 'נשלח למורה' : 'ההקלטה נשמרה'}</h2>
          {analysis ? (
            <AnalysisView analysis={analysis} onDrill={analysis.problem_bars.length && !drillNote ? drill : undefined} />
          ) : <p>{result.summary}</p>}
          {drillNote && <p className="notice" role="status">{drillNote}</p>}
        </section>
      )}
    </div>
  )
}
