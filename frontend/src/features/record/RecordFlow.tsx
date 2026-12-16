import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { api, type Assignment } from '../../api/client'
import { reportApi, type PracticeReport } from '../../api/report'
import pipo from '../../assets/figma/pipo-wave.png'
import { clock } from './clock'
import { AudioLevel, Feedback, Instruction, Metric, PipoCard, RecButton, RecHeader, RecorderButton } from './parts'

type Step = 'before' | 'recording' | 'paused' | 'analysing' | 'summary' | 'failed'

function micError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'אין הרשאה למיקרופון. אשרו גישה למיקרופון בדפדפן ונסו שוב.'
  if (name === 'NotFoundError') return 'לא נמצא מיקרופון. חברו מיקרופון ונסו שוב.'
  if (!navigator.mediaDevices) return 'הדפדפן לא מאפשר הקלטה בכתובת הזאת. בטלפון צריך לפתוח את האפליקציה בכתובת https.'
  return e instanceof Error ? e.message : String(e)
}

/** Figma "Pipo Record" 1–5: get ready, record (with a pause), Pipo listens, then the summary and the reports. */
export default function RecordFlow({ studentId, assignment, firstName, onExit, onDone, onConcert }: {
  studentId: number
  assignment: Assignment | null
  firstName: string
  onExit: () => void
  onConcert?: () => void // a performance run instead: the concert stage
  onDone: () => void // a recording was saved: the home screen refreshes its lists
}) {
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('before')
  const [seconds, setSeconds] = useState(0)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<PracticeReport | null>(null)
  const [teacher, setTeacher] = useState('המורה')
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const take = useRef<Blob | null>(null)

  useEffect(() => {
    reportApi.teacherName().then(setTeacher).catch(() => undefined)
    return () => {
      window.clearInterval(timer.current)
      if (recorder.current?.state !== 'inactive') recorder.current?.stop()
    }
  }, [])

  const title = assignment?.piece_title ?? 'נגינה חופשית'
  const detail = [assignment?.pages && `עמוד ${assignment.pages}`, assignment?.book].filter(Boolean).join('  ·  ') || null

  function tick() {
    window.clearInterval(timer.current)
    timer.current = window.setInterval(() => setSeconds((s) => s + 1), 1000)
  }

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
        take.current = new Blob(chunks, { type: rec.mimeType })
        send()
      }
      rec.start()
      recorder.current = rec
      setStream(s)
      setSeconds(0)
      tick()
      setStep('recording')
    } catch (e) {
      setError(micError(e))
    }
  }

  function pause() {
    recorder.current?.pause()
    window.clearInterval(timer.current)
    setStep('paused')
  }

  function resume() {
    recorder.current?.resume()
    tick()
    setStep('recording')
  }

  function finish() {
    window.clearInterval(timer.current)
    setStep('analysing')
    recorder.current?.stop()
  }

  async function send() {
    if (!take.current) return
    setStep('analysing')
    setError(null)
    try {
      const session = await api.uploadRecording(studentId, assignment?.id ?? null, take.current, 'practice')
      onDone()
      setReport(await reportApi.get(session.id))
      setStep('summary')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setStep('failed')
    }
  }

  if (step === 'before') {
    return (
      <div className="record-flow">
        <RecHeader title="תרגול בבית" onBack={onExit} />
        <PipoCard eyebrow={assignment ? `המשימה של ${teacher}` : undefined} title={title} line={detail} />
        <h2 className="rec-section">לפני שמתחילים</h2>
        <ol className="rec-instructions">
          <Instruction n={1} title="פתחו את דף התווים" hint={assignment?.pages ? `עמוד ${assignment.pages}, על הפסנתר` : 'הניחו אותו על הפסנתר'} />
          <Instruction n={2} title="הניחו את הטלפון ליד הפסנתר" hint="ודאו שהמיקרופון לא מכוסה" />
        </ol>
        <section className="rec-privacy">
          <h2>מי יקבל את הסיכום?</h2>
          <p>בסיום יופיע דוח אצל ההורים ואצל {teacher}.<br />ההקלטה נשמרת באפליקציה, ורק אתם ו{teacher} יכולים לשמוע אותה.</p>
        </section>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="rec-action">
          <RecorderButton state="start" onClick={start} aria-label="התחלת הקלטה" />
          <p>התחלת הקלטה</p>
        </div>
        {onConcert && assignment && <RecButton kind="quiet" onClick={onConcert}>אימון הופעה: ריצה אחת כמו על הבמה</RecButton>}
      </div>
    )
  }

  if (step === 'recording' || step === 'paused') {
    const paused = step === 'paused'
    return (
      <div className="record-flow">
        <p className="rec-title">{title}</p>
        <PipoCard tone={paused ? 'butter' : 'lilac'} eyebrow={detail} title={paused ? 'עוצרים לרגע' : 'אני מקשיב לך'}
          line={paused ? 'אפשר להמשיך כשתהיו מוכנים' : 'נגנו מהדף בקצב שלכם'} />
        <section className="rec-session" aria-live="polite">
          <p className="rec-session-state">{paused ? 'ההקלטה מושהית' : 'ההקלטה פעילה'}</p>
          <p className="rec-session-time" dir="ltr" role="timer">{clock(seconds)}</p>
          <AudioLevel stream={stream} paused={paused} />
        </section>
        <div className="rec-action">
          <RecorderButton state="stop" onClick={finish} aria-label="סיום הקלטה וניתוח" />
          <p>סיום הקלטה וניתוח</p>
        </div>
        <RecButton kind="secondary" onClick={paused ? resume : pause}>{paused ? 'המשך הקלטה' : 'השהיה'}</RecButton>
      </div>
    )
  }

  if (step === 'analysing' || step === 'failed') {
    return (
      <div className="record-flow is-centered">
        <p className="rec-title">{title}</p>
        <img className="rec-big-pipo" src={pipo} width={178} height={188} alt="" draggable={false} />
        {step === 'failed' ? (
          <>
            <h2 className="rec-big-title">משהו השתבש בשליחה</h2>
            <p className="rec-big-line">{error}</p>
            <RecButton kind="secondary" onClick={send}>ניסיון נוסף</RecButton>
            <RecButton kind="quiet" onClick={onExit}>חזרה לתרגילים</RecButton>
          </>
        ) : (
          <>
            <h2 className="rec-big-title">בוא נשמע איך ניגנת</h2>
            <p className="rec-big-line">פיפו בודק את הקצב ואת הצלילים</p>
            <RecorderButton state="waiting" />
            <p className="rec-foot" role="status">הדוח יגיע להורים ול{teacher} בסיום הניתוח</p>
          </>
        )}
      </div>
    )
  }

  // summary
  const r = report!
  return (
    <div className="record-flow">
      <RecHeader title="סיכום התרגול" />
      <PipoCard tone="mint" eyebrow={r.piece_title} title={r.student_headline || `כל הכבוד, ${firstName}!`} line={r.student_line} />
      <div className="rec-metrics">
        <Metric label="זמן נגינה" value={clock(r.duration_seconds ?? seconds)} />
        <Metric tone="butter" label="קצב ממוצע" value={r.avg_bpm ? `${Math.round(r.avg_bpm)} BPM` : '—'} />
      </div>
      <Feedback title="בפעם הבאה">{r.next_time}</Feedback>
      <h2 className="rec-section">הדוחות נשלחו</h2>
      <ul className="rec-recipients">
        <li>
          <div><strong>להורים</strong><span>סיכום התרגול בבית</span></div>
          <button type="button" onClick={() => navigate(`/reports/${r.session_id}/parent`)}>לצפייה</button>
        </li>
        <li>
          <div><strong>ל{r.teacher_name}</strong><span>ניתוח לפי תיבות</span></div>
          <button type="button" onClick={() => navigate(`/reports/${r.session_id}/teacher`)}>לצפייה</button>
        </li>
      </ul>
      <RecButton onClick={onExit}>חזרה לתרגילים</RecButton>
    </div>
  )
}
