import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import Avatar from '../../ui/pipo/Avatar'
import { PipoButton } from '../../ui/pipo/Controls'
import { useTeacherName } from '../../ui/pipo/useTeacherName'
import { api, parseAnalysis, type Assignment, type HomeworkTask, type Lesson, type PracticeSession, type RecordingMode, type ScoreNotes } from '../../api/client'
import PracticeChecklist from './PracticeChecklist'
import { useAuth } from '../auth/useAuth'
import AnalysisView from './AnalysisView'
import ConcertHistory from './ConcertHistory'
import ConcertResult from './ConcertResult'
import ScorePage from '../../ui/ScorePage'
import WeekDots from '../../ui/WeekDots'
import { weekApi, type Week } from '../../api/week'
import LiveStaff from '../../ui/LiveStaff'
import playCircle from '../../assets/figma/play-circle.svg'
import playTriangle from '../../assets/figma/play-triangle.svg'
import replayIcon from '../../assets/figma/replay.svg'
import GuidedPractice from './GuidedPractice'
import type { PipoMood } from '../../ui/Pipo'

function micError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'אין הרשאה למיקרופון. אשרו גישה למיקרופון בדפדפן ונסו שוב.'
  if (name === 'NotFoundError') return 'לא נמצא מיקרופון. חברו מיקרופון ונסו שוב.'
  if (!navigator.mediaDevices) return 'הדפדפן לא מאפשר הקלטה בכתובת הזאת. בטלפון צריך לפתוח את האפליקציה בכתובת https.'
  return e instanceof Error ? e.message : String(e)
}

const COUNTDOWN = 5 // seconds on stage before playing: settle, breathe, hear the tempo

/** "Good morning / afternoon / evening / night", by the hour. */
function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return 'בוקר טוב'
  if (hour >= 12 && hour < 17) return 'צהריים טובים'
  if (hour >= 17 && hour < 22) return 'ערב טוב'
  return 'לילה טוב'
}

/** "The next lesson is on Monday at 16:00"; the date is added when it is more than a week away. */
function nextLessonLine(startsAt: string, now: number): string {
  const d = new Date(startsAt)
  const day = d.toLocaleDateString('he-IL', { weekday: 'long' })
  const time = d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
  const far = d.getTime() - now > 6 * 24 * 3600 * 1000
  const date = far ? ` ${d.getDate()}.${d.getMonth() + 1}` : ''
  return `השיעור הבא ב${day}${date} בשעה ${time}`
}

const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function StudentPractice() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const teacher = useTeacherName()
  const studentId = user?.students[0]?.id ?? null
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [assignmentId, setAssignmentId] = useState<number | null>(null)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [sending, setSending] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [result, setResult] = useState<PracticeSession | null>(null)
  const [week, setWeek] = useState<Week | null>(null)
  // The week strip refreshes after each recording, so today's key lights up straight away.
  useEffect(() => {
    if (studentId) weekApi.get(studentId).then(setWeek).catch(() => setWeek(null))
  }, [studentId, result])
  const [error, setError] = useState<string | null>(null)
  const [homework, setHomework] = useState<HomeworkTask[]>([])
  const [drillNote, setDrillNote] = useState<string | null>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [mode, setMode] = useState<RecordingMode>('practice')
  const [countdown, setCountdown] = useState<number | null>(null)
  const [historyKey, setHistoryKey] = useState(0)
  const [finished, setFinished] = useState<string | null>(null)
  const [nextLesson, setNextLesson] = useState<string | null>(null)
  const [sessions, setSessions] = useState<PracticeSession[]>([])
  const [lastLesson, setLastLesson] = useState<Lesson | null>(null)
  const [showLesson, setShowLesson] = useState(false)
  // Home lists the pieces; tapping one opens the recorder for it.
  const [view, setView] = useState<'home' | 'record' | 'guide'>('home')
  const [guide, setGuide] = useState<{ id: number; title: string; score: ScoreNotes } | null>(null)
  const [now] = useState(() => Date.now())
  const countdownTimer = useRef<number | undefined>(undefined)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  useEffect(() => {
    if (studentId) {
      api.listAssignments(studentId).then(setAssignments).catch(fail)
      api.listHomework(studentId).then(setHomework).catch(fail)
      api.listSessions(studentId).then(setSessions).catch(() => setSessions([]))
      api.listLessons(studentId).then((lessons) => {
        const upcoming = lessons
          .filter((l) => l.status === 'scheduled' && new Date(l.starts_at).getTime() > Date.now())
          .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
        setNextLesson(upcoming[0]?.starts_at ?? null)
        const done = lessons.filter((l) => l.status === 'done').sort((a, b) => b.starts_at.localeCompare(a.starts_at))
        setLastLesson(done[0] ?? null)
      }).catch(() => setNextLesson(null))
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
      api.listSessions(studentId).then(setSessions).catch(() => undefined)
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
      setFinished(updated.completed && !t.completed ? updated.title : null)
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

  const firstName = user?.name.trim().split(/\s+/)[0] ?? ''
  const pipo = pipoLine()

  /** What Pipo says right now: one short line about this moment. */
  function pipoLine(): { mood: PipoMood; text: string } {
    if (sending) return { mood: 'think', text: 'רגע, אני מקשיב להקלטה…' }
    if (recording) return { mood: 'happy', text: mode === 'concert' ? 'אני בשורה הראשונה. ממשיכים עד הסוף!' : 'אני מקשיב. נגנו בנחת.' }
    if (countdown !== null) return { mood: 'happy', text: 'נושמים עמוק…' }
    const concert = analysis?.concert
    if (concert && concert.level !== 'no_score') {
      if (concert.level === 'ready') return { mood: 'cheer', text: 'מוכנים לבמה! אני כבר מוחא כנפיים.' }
      if (concert.level === 'almost') return { mood: 'happy', text: 'כמעט שם! עוד ריצה או שתיים.' }
      return { mood: 'happy', text: 'ככה מתאמנים על הופעה. מסתכלים על הצעד הבא ומנסים שוב.' }
    }
    if (analysis && analysis.accuracy_percent !== null && mode === 'practice') {
      const pct = Math.round(analysis.accuracy_percent)
      if (pct >= 90 && analysis.problem_bars.length === 0) return { mood: 'cheer', text: `וואו, ${pct}% נקי! כל הכבוד.` }
      if (analysis.problem_bars.length) {
        const bars = analysis.problem_bars.length === 1 ? `תיבה ${analysis.problem_bars[0]}` : `תיבות ${analysis.problem_bars.join(', ')}`
        return { mood: 'happy', text: `יפה! עכשיו נתרגל לאט את ${bars}, ואז עוד הקלטה.` }
      }
    }
    if (result) return { mood: 'happy', text: 'שלחתי למורה. רוצים לנגן עוד פעם?' }
    if (finished) return { mood: 'cheer', text: `סיימתם: ${finished}!` }
    if (mode === 'concert') return { mood: 'happy', text: 'בוחרים יצירה אחת, ומנגנים אותה כמו על הבמה. אם יש טעות, לא עוצרים.' }
    if (openHomework.length === 0) return { mood: 'happy', text: 'אין תרגילים פתוחים. רוצים לנגן לי משהו?' }
    return { mood: 'happy', text: openHomework.length === 1 ? 'יש תרגיל אחד להיום. מתחילים בהקלטה קצרה?' : `יש ${openHomework.length} תרגילים להיום. מתחילים בהקלטה קצרה?` }
  }
  const busy = recording || sending || countdown !== null
  /** A piece with a score opens the step-by-step guide; one without opens the recorder. */
  function openPiece(a: Assignment) {
    api.scoreNotes(a.id)
      .then((score) => {
        if (score.bars.length === 0) throw new Error('empty')
        setGuide({ id: a.id, title: a.piece_title, score })
        setView('guide')
        window.scrollTo({ top: 0 })
      })
      .catch(() => openRecorder(a.id))
  }

  /** The Pipo recording flow, with the piece's newest open task when there is one. */
  function openRecorder(id: number | null) {
    const task = openHomework.filter((h) => id !== null && h.assignment_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
    const q = new URLSearchParams()
    if (id) q.set('assignment', String(id))
    if (task) q.set('homework', String(task.id))
    navigate(`/practice/record${q.size ? `?${q}` : ''}`)
  }
  /** The stage rehearsal keeps its own screen: one take, straight to the teacher. */
  function openConcert() {
    setAssignmentId(assignments[0]?.id ?? null)
    setMode('concert')
    setResult(null)
    setView('record')
    window.scrollTo({ top: 0 })
  }
  const pieces = mode === 'concert' ? assignments : [{ id: 0, piece_title: 'חופשי' }, ...assignments]

  if (view === 'guide' && guide) {
    return (
      <GuidedPractice key={guide.id} pieceTitle={guide.title} score={guide.score} firstName={firstName}
        nextLesson={nextLesson ? nextLessonLine(nextLesson, now) : null}
        onExit={() => setView('home')} onRecord={() => openRecorder(guide.id)} />
    )
  }

  return (
    <div className="practice">
      {view === 'home' && <header className="home-head">
        <Avatar state={pipo.mood === 'cheer' ? 'celebrate' : 'welcome'} size={109} className="is-hop" />
        <div className="home-hello">
          <h1>{greetingFor(new Date(now).getHours())} {firstName}</h1>
          {nextLesson && <p>{nextLessonLine(nextLesson, now)}</p>}
          {week && (
            <div className="home-week">
              <WeekDots days={week.days} />
              {week.streak >= 2 && <span className="week-streak">רצף של {week.streak} ימים</span>}
            </div>
          )}
        </div>
      </header>}

      {view === 'home' && (
        <>
          <section className="pieces-card" aria-labelledby="pieces-title">
            <h2 id="pieces-title">{assignments.length === 0 ? 'עוד אין קטעים לתרגול' : assignments.length === 1 ? `${teacher} העלתה קטע אחד לתרגול:` : `${teacher} העלתה ${assignments.length} קטעים לתרגול:`}</h2>
            <ul>
              {assignments.map((a) => {
                const played = sessions.some((x) => x.assignment_id === a.id)
                return (
                  <li key={a.id}>
                    <button type="button" className={`piece-row ${played ? 'is-played' : ''}`} onClick={() => openPiece(a)}>
                      <span className="piece-name">{a.piece_title}</span>
                      {played
                        ? <img className="piece-replay" src={replayIcon} width={37} height={37} alt="" />
                        : <span className="piece-play" aria-hidden="true"><img src={playCircle} width={45} height={45} alt="" /><img className="piece-play-tri" src={playTriangle} width={25} height={20} alt="" /></span>}
                      <span className="visually-hidden">{played ? 'לנגן שוב' : 'להתחיל לנגן'}</span>
                    </button>
                  </li>
                )
              })}
              <li>
                <button type="button" className="piece-row" onClick={() => openRecorder(null)}>
                  <span className="piece-name">לנגן משהו חופשי</span>
                  <span className="piece-play" aria-hidden="true"><img src={playCircle} width={45} height={45} alt="" /><img className="piece-play-tri" src={playTriangle} width={25} height={20} alt="" /></span>
                </button>
              </li>
            </ul>
          </section>

          {assignments.length > 0 && (
            <div className="home-shortcuts">
              <PipoButton variant="quiet" onClick={openConcert}>אימון הופעה</PipoButton>
            </div>
          )}

          {lastLesson && (
            <section className={`lesson-card ${showLesson ? 'is-open' : ''}`}>
              <button type="button" aria-expanded={showLesson} onClick={() => setShowLesson((v) => !v)}>
                {showLesson ? 'מה היה בשיעור האחרון' : 'בוא תראה מה היה בשיעור האחרון'}
              </button>
              {showLesson && (
                <div className="lesson-body">
                  <p>{lastLesson.learned || 'המורה עוד לא כתבה סיכום לשיעור הזה.'}</p>
                  {lastLesson.homework.length > 0 && (
                    <ul>{lastLesson.homework.map((h) => <li key={h.id}>{h.title}</li>)}</ul>
                  )}
                </div>
              )}
            </section>
          )}

        </>
      )}

      {view === 'record' && (<>
      <button type="button" className="back-home" onClick={() => setView('home')} disabled={busy}>‹ חזרה</button>
      <section className={`stand ${recording ? 'is-live' : ''} ${mode === 'concert' ? 'is-stage' : ''}`} aria-labelledby="stand-title">
        <p className="stand-says" role="status">{pipo.text}</p>
        <div className="stand-head">
          <h2 id="stand-title" className="stand-title">{mode === 'concert' ? 'אימון הופעה' : 'הקלטה'}</h2>
          <div className="mode-switch" role="group" aria-label="סוג ההקלטה">
            <button type="button" aria-pressed={mode === 'practice'} onClick={() => switchMode('practice')} disabled={busy}>תרגול</button>
            <button type="button" aria-pressed={mode === 'concert'} onClick={() => switchMode('concert')} disabled={busy}>הופעה</button>
          </div>
        </div>

        <p className="record-piece">{assignment ? assignment.piece_title : 'נגינה חופשית'}</p>
        {studentId && mode === 'concert' && !assignmentId && pieces.length > 0 && (
          <div className="piece-chips" role="radiogroup" aria-label="מה מנגנים?">
            {pieces.map((a) => {
              const selected = (assignmentId ?? 0) === a.id
              return (
                <button key={a.id} type="button" role="radio" aria-checked={selected} disabled={busy}
                  onClick={() => setAssignmentId(a.id || null)}>
                  {a.piece_title}
                </button>
              )
            })}
          </div>
        )}
        {assignment?.notes && !busy && <p className="teacher-note"><span>מהמורה: </span>{assignment.notes}</p>}
        {assignment && !busy && <ScorePage assignment={assignment} />}

        {countdown !== null && (
          <div className="countdown" role="timer" aria-live="assertive">
            <span className="countdown-number">{countdown}</span>
            <span>נושמים… עוד רגע מתחילים</span>
            <button className="btn ghost" onClick={leaveStage}>ביטול</button>
          </div>
        )}

        <div className="recorder" aria-live="polite" hidden={countdown !== null}>
          {recording && <LiveStaff stream={stream} />}
          {!blob && (
            <button
              className={`record-btn ${recording ? 'is-recording' : ''}`}
              onClick={recording ? stop : mode === 'concert' ? takeStage : start}
              disabled={!studentId || sending || (mode === 'concert' && !recording && !assignmentId)}
              aria-label={recording ? (mode === 'concert' ? 'סיום ההופעה' : 'עצירת ההקלטה') : (mode === 'concert' ? 'עלייה לבמה' : 'התחלת הקלטה')}
            >
              <span className="record-icon" aria-hidden="true" />
            </button>
          )}
          <p className="recorder-status">
            {!studentId
              ? 'החשבון לא מקושר לתלמיד/ה'
              : recording
                ? <>{mode === 'concert' ? 'על הבמה' : 'מקליט'} <span className="timer">{formatTime(seconds)}</span></>
                : sending
                  ? (mode === 'concert' ? 'שולחים את ההופעה למורה…' : 'מנתח את הנגינה…')
                  : blob
                    ? 'אפשר להאזין לפני השליחה'
                    : mode === 'concert'
                      ? (assignmentId ? 'עלייה לבמה' : 'בחרו יצירה')
                      : 'התחלת הקלטה'}
          </p>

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

      {mode === 'concert' && studentId && assignmentId && (
        <ConcertHistory key={`${assignmentId}-${historyKey}`} studentId={studentId} assignmentId={assignmentId} />
      )}

      {mode === 'practice' && (
        openHomework.length > 0 && (
            <section className="checklist" aria-labelledby="hw-title">
              <h2 id="hw-title">התרגילים של היום</h2>
              <PracticeChecklist tasks={openHomework} onRep={rep} />
            </section>
      ))}
      </>)}
    </div>
  )
}
