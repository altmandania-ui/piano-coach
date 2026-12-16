import { useEffect, useRef, useState } from 'react'
import { api, parseAnalysis, type Assignment, type HomeworkTask, type PracticeSession, type RecordingMode } from '../../api/client'
import HomeworkList from './HomeworkList'
import { useAuth } from '../auth/useAuth'
import AnalysisView from './AnalysisView'
import ConcertHistory from './ConcertHistory'
import ConcertResult from './ConcertResult'
import LiveStaff from '../../ui/LiveStaff'

function micError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'אין הרשאה למיקרופון. אשרו גישה למיקרופון בדפדפן ונסו שוב.'
  if (name === 'NotFoundError') return 'לא נמצא מיקרופון. חברו מיקרופון ונסו שוב.'
  if (!navigator.mediaDevices) return 'הדפדפן לא מאפשר הקלטה בכתובת הזאת. בטלפון צריך לפתוח את האפליקציה בכתובת https.'
  return e instanceof Error ? e.message : String(e)
}

const COUNTDOWN = 5 // seconds on stage before playing: settle, breathe, hear the tempo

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
  const [mode, setMode] = useState<RecordingMode>('practice')
  const [countdown, setCountdown] = useState<number | null>(null)
  const [historyKey, setHistoryKey] = useState(0)
  const countdownTimer = useRef<number | undefined>(undefined)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  useEffect(() => {
    if (studentId) {
      api.listAssignments(studentId).then(setAssignments).catch(fail)
      api.listHomework(studentId).then(setHomework).catch(fail)
    }
    return () => {
      window.clearInterval(timer.current)
      window.clearInterval(countdownTimer.current)
    }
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
        stream.getTracks().forEach((t) => t.stop())
        setStream(null)
        // A performance has one take: it goes straight to the teacher, no listening back and retrying.
        if (mode === 'concert') {
          send(b)
        } else {
          setBlob(b)
          setAudioUrl(URL.createObjectURL(b))
        }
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

  function takeStage() {
    setError(null)
    setResult(null)
    // Counted outside React state: starting the microphone is a side effect and must happen exactly once.
    let left = COUNTDOWN
    setCountdown(left)
    countdownTimer.current = window.setInterval(() => {
      left -= 1
      if (left > 0) {
        setCountdown(left)
        return
      }
      window.clearInterval(countdownTimer.current)
      setCountdown(null)
      start()
    }, 1000)
  }

  function leaveStage() {
    window.clearInterval(countdownTimer.current)
    setCountdown(null)
  }

  function switchMode(next: RecordingMode) {
    setMode(next)
    setResult(null)
    setBlob(null)
    setAudioUrl(null)
    setError(null)
  }

  async function send(take: Blob | null = blob) {
    if (!take || !studentId) return
    setSending(true)
    setError(null)
    try {
      setResult(await api.uploadRecording(studentId, assignmentId, take, mode))
      setBlob(null)
      setHistoryKey((k) => k + 1)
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
      <h1 className="greeting">שלום {user?.name}</h1>

      {/* On stage there is one piece and nothing else: homework waits until after the performance. */}
      {openHomework.length > 0 && mode === 'practice' && (
        <section className="panel today">
          <h3>מה מתרגלים היום</h3>
          <HomeworkList tasks={openHomework} onRep={rep} />
        </section>
      )}

      <section className={`stand ${recording ? 'is-live' : ''} ${mode === 'concert' ? 'is-stage' : ''}`} aria-labelledby="stand-title">
        <div className="stand-head">
          <h3 id="stand-title" className="stand-title">{mode === 'concert' ? 'אימון הופעה' : 'הקלטת תרגול'}</h3>
          <div className="mode-switch" role="group" aria-label="סוג ההקלטה">
            <button type="button" aria-pressed={mode === 'practice'} onClick={() => switchMode('practice')} disabled={recording || sending || countdown !== null}>תרגול</button>
            <button type="button" aria-pressed={mode === 'concert'} onClick={() => switchMode('concert')} disabled={recording || sending || countdown !== null}>הופעה</button>
          </div>
        </div>
        {studentId && (
          <label className="field">
            <span>מה מנגנים?</span>
            <select value={assignmentId ?? ''} onChange={(e) => setAssignmentId(Number(e.target.value) || null)} disabled={recording || countdown !== null}>
              <option value="">{mode === 'concert' ? 'בחרו יצירה' : 'תרגול חופשי'}</option>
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

        {mode === 'concert' && !recording && countdown === null && !sending && (
          <ol className="stage-routine">
            <li>שבו נוח, כפות הרגליים על הרצפה, ונשמו עמוק.</li>
            <li>שמעו בראש את הקצב של התיבות הראשונות.</li>
            <li>נגנו עד הסוף. אם יש טעות, לא עוצרים: ממשיכים לפעמה הבאה.</li>
          </ol>
        )}

        {countdown !== null && (
          <div className="countdown" role="timer" aria-live="assertive">
            <span className="countdown-number">{countdown}</span>
            <span>נושמים… עוד רגע מתחילים</span>
            <button className="btn ghost" onClick={leaveStage}>ביטול</button>
          </div>
        )}

        <div className="recorder" aria-live="polite" hidden={countdown !== null}>
          <div className="record-stage">
            <LiveStaff stream={stream} />
            <button
              className={`record-btn ${recording ? 'is-recording' : ''}`}
              onClick={recording ? stop : mode === 'concert' ? takeStage : start}
              disabled={!studentId || sending || (mode === 'concert' && !recording && !assignmentId)}
              aria-label={recording ? (mode === 'concert' ? 'סיום ההופעה' : 'עצירת ההקלטה') : (mode === 'concert' ? 'עלייה לבמה' : 'התחלת הקלטה')}
            >
              <span className="record-icon" aria-hidden="true" />
            </button>
          </div>
          <p className="recorder-status">
            {!studentId
              ? 'החשבון לא מקושר לתלמיד/ה'
              : recording
                ? <>{mode === 'concert' ? 'על הבמה' : 'מקליט'} <span className="timer">{formatTime(seconds)}</span></>
                : sending && mode === 'concert'
                  ? 'שולחים את ההופעה למורה…'
                  : mode === 'concert'
                    ? (assignmentId ? 'לחצו כדי לעלות לבמה' : 'בחרו יצירה כדי להתחיל')
                    : blob
                  ? 'אפשר להאזין לפני השליחה'
                  : 'לחצו כדי להתחיל להקליט'}
          </p>
          {!recording && studentId && !blob && !result && mode === 'practice' && (
            <p className="hint">הניחו את הטלפון ליד הפסנתר ונגנו מההתחלה.</p>
          )}
          {recording && mode === 'concert' && <p className="hint">ממשיכים לנגן עד הסוף, גם אם משהו משתבש.</p>}

          {audioUrl && !recording && blob && (
            <div className="review">
              <audio controls src={audioUrl} />
              <div className="review-actions">
                <button className="btn primary" onClick={() => send()} disabled={sending}>
                  {sending ? 'מנתח את הנגינה…' : 'שליחה למורה'}
                </button>
                <button className="btn ghost" onClick={start} disabled={sending}>הקלטה מחדש</button>
              </div>
            </div>
          )}
        </div>
      </section>

      {error && <p className="error" role="alert">{error}</p>}

      {mode === 'concert' && studentId && assignmentId && (
        <ConcertHistory key={`${assignmentId}-${historyKey}`} studentId={studentId} assignmentId={assignmentId} />
      )}

      {result && analysis?.concert && (
        <section className="panel result">
          <h2>ההופעה נשלחה למורה</h2>
          <ConcertResult readiness={analysis.concert} />
          <details className="concert-more">
            <summary>הניתוח המלא, תיבה אחר תיבה</summary>
            <AnalysisView analysis={analysis} />
          </details>
        </section>
      )}

      {result && !analysis?.concert && (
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
