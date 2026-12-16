import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { lessonRecordingApi, type RecordingState } from '../../api/lessonRecording'
import LiveStaff from '../../ui/LiveStaff'
import PipoSays from '../../ui/PipoSays'
import { formatDuration, useRecorder } from '../../ui/useRecorder'
import SummaryForm from './SummaryForm'

const when = (iso: string) =>
  new Date(iso).toLocaleString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** The teacher records a whole lesson; Pipo drafts the summary; the teacher edits and approves it. */
export default function LessonRecorder() {
  const lessonId = Number(useParams().id)
  const [state, setState] = useState<RecordingState | null>(null)
  const [uploading, setUploading] = useState(false)
  const [writing, setWriting] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  const rec = useRecorder(async (audio) => {
    setUploading(true)
    try {
      setState(await lessonRecordingApi.upload(lessonId, audio))
    } catch (e) {
      fail(e)
    } finally {
      setUploading(false)
    }
  })

  useEffect(() => {
    lessonRecordingApi.state(lessonId).then(setState).catch(fail)
  }, [lessonId])

  async function listen() {
    try {
      setAudioUrl(await lessonRecordingApi.audioUrl(lessonId))
    } catch (e) {
      fail(e)
    }
  }

  async function retry() {
    setUploading(true)
    setError(null)
    try {
      setState(await lessonRecordingApi.retry(lessonId))
    } catch (e) {
      fail(e)
    } finally {
      setUploading(false)
    }
  }

  if (!state) return <div className="page narrow-page">{error ? <p className="error" role="alert">{error}</p> : <p className="muted">טוען…</p>}</div>

  const status = state.summary_status
  const reviewing = !uploading && (writing || (state.has_recording && status !== null && status !== 'approved'))

  return (
    <div className="page narrow-page lesson-recorder">
      <Link className="back" to={`/students/${state.student_id}`}>לדף של {state.student_name}</Link>
      <header>
        <h1>השיעור של {state.student_name}</h1>
        <p className="muted">{when(state.starts_at)}</p>
      </header>

      {status === 'approved' ? (
        <>
          <PipoSays mood="cheer">הסיכום נשמר. {state.student_name} וההורים כבר רואים מה למדתם ומה מתרגלים.</PipoSays>
          <div className="form-actions">
            <Link className="btn primary" to={`/students/${state.student_id}`}>לדף התלמיד/ה</Link>
            {state.has_recording && !audioUrl && <button className="btn" onClick={listen}>האזנה להקלטה</button>}
          </div>
        </>
      ) : uploading ? (
        <PipoSays mood="think">אני מקשיב לשיעור ומכין סיכום. זה יכול לקחת דקה או שתיים…</PipoSays>
      ) : reviewing ? (
        <>
          {status === 'draft' && <PipoSays mood="cheer">הכנתי טיוטה של הסיכום. בדקי ותקני, ושום דבר לא נשמר לפני האישור.</PipoSays>}
          {status === 'no_key' && <PipoSays>ההקלטה נשמרה. אין מפתח Gemini, אז את הסיכום כותבים כאן.</PipoSays>}
          {status === 'failed' && (
            <div className="summary-failed">
              <PipoSays mood="think">לא הצלחתי להכין סיכום הפעם. ההקלטה שמורה.</PipoSays>
              {state.error && <p className="muted small">{state.error}</p>}
              <button className="btn" onClick={retry}>לנסות שוב</button>
            </div>
          )}
          {state.has_recording && (audioUrl
            ? <audio controls src={audioUrl} className="lesson-audio" />
            : <button className="link-btn" onClick={listen}>האזנה להקלטה</button>)}
          <section className="panel">
            <SummaryForm
              key={status ?? 'manual'}
              initial={state.draft}
              onApprove={async (draft) => setState(await lessonRecordingApi.approve(lessonId, draft))}
            />
          </section>
        </>
      ) : (
        <>
          <PipoSays>
            {rec.recording
              ? 'אני מקשיב. אפשר לשכוח ממני עד סוף השיעור.'
              : state.ai_available
                ? 'שימי את הטלפון ליד הפסנתר ולחצי להקליט. בסוף השיעור אכין טיוטה של סיכום.'
                : 'אפשר להקליט את השיעור ולשמור אותו. לסיכום אוטומטי צריך להוסיף מפתח Gemini.'}
          </PipoSays>
          <section className={`stand ${rec.recording ? 'is-live' : ''}`} aria-label="הקלטת השיעור">
            <div className="recorder" aria-live="polite">
              {rec.recording && <LiveStaff stream={rec.stream} />}
              <button className={`record-btn ${rec.recording ? 'is-recording' : ''}`} onClick={rec.recording ? rec.stop : rec.start}
                aria-label={rec.recording ? 'סיום השיעור' : 'התחלת הקלטת השיעור'}>
                <span className="record-icon" aria-hidden="true" />
              </button>
              <p className="recorder-status">
                {rec.recording ? <>מקליט <span className="timer">{formatDuration(rec.seconds)}</span></> : 'התחלת הקלטה'}
              </p>
              {rec.recording && <p className="hint">בסוף השיעור לחצי שוב כדי לסיים.</p>}
            </div>
          </section>
          {rec.error && <p className="error" role="alert">{rec.error}</p>}
          {!rec.recording && (
            <>
              <p className="privacy-note">
                ההקלטה נשמרת רק אצלך ולא נשלחת למשפחה.
                {state.ai_available && ' לסיכום היא נשלחת ל-Gemini של Google ונמחקת משם מיד אחרי העיבוד. הקליטו רק בהסכמת ההורים.'}
              </p>
              <button className="link-btn" onClick={() => setWriting(true)}>לכתוב סיכום בלי הקלטה</button>
            </>
          )}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
