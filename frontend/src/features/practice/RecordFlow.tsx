import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api, parseAnalysis, type Assignment, type HomeworkTask, type PracticeSession } from '../../api/client'
import { useAuth } from '../auth/useAuth'
import { useRecorder } from '../../ui/useRecorder'
import Avatar from '../../ui/pipo/Avatar'
import { Feedback, InfoCard, Instruction, Metric, MetricPair, RowCard, SectionTitle, TeacherMessage } from '../../ui/pipo/Cards'
import { PipoButton, Recorder, ScreenHeader } from '../../ui/pipo/Controls'
import { Session } from '../../ui/pipo/Session'
import { MoodPicker } from '../../ui/pipo/Mood'
import { andToPerson, barsPlayed, formatClock, firstName, ofPerson, sessionBpm, taskLine, toPerson } from '../../ui/pipo/format'
import { useTeacherName } from '../../ui/pipo/useTeacherName'

type Step = 'before' | 'recording' | 'analyzing' | 'summary'

/**
 * Recording one task at home, as in Figma "Pipo Record / 1–5": get ready, record (with a pause),
 * Pipo listens, then a short summary with the reports that went to the family and the teacher.
 * Opened from the student home as /practice/record?assignment=…&homework=…
 */
export default function RecordFlow() {
  const { user } = useAuth()
  const studentId = user?.students[0]?.id ?? null
  const [params] = useSearchParams()
  const assignmentId = Number(params.get('assignment')) || null
  const homeworkId = Number(params.get('homework')) || null
  const teacher = useTeacherName()

  const [assignment, setAssignment] = useState<Assignment | null>(null)
  const [homework, setHomework] = useState<HomeworkTask | null>(null)
  const [step, setStep] = useState<Step>('before')
  const [result, setResult] = useState<PracticeSession | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!studentId) return
    api.listAssignments(studentId).then((all) => setAssignment(all.find((a) => a.id === assignmentId) ?? null)).catch(() => undefined)
    if (homeworkId) api.listHomework(studentId).then((all) => setHomework(all.find((h) => h.id === homeworkId) ?? null)).catch(() => undefined)
  }, [studentId, assignmentId, homeworkId])

  const rec = useRecorder(async (audio) => {
    if (!studentId) return
    setStep('analyzing')
    setError(null)
    try {
      const pieceId = assignmentId ?? homework?.assignment_id ?? null
      setResult(await api.uploadRecording(studentId, pieceId, audio, 'practice', homeworkId))
      setStep('summary')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setStep('before')
    }
  })


  const title = assignment?.piece_title ?? homework?.title ?? 'נגינה חופשית'
  const line = homework ? taskLine(homework) : null
  const directions = homework?.directions ?? assignment?.notes ?? null

  function again() {
    setResult(null)
    setStep('before')
  }

  // While the microphone is on, the recording screen shows, whatever step came before.
  const screen: Step = rec.recording ? 'recording' : step

  if (screen === 'before') {
    return (
      <div className="pipo-screen">
        <ScreenHeader title="תרגול בבית" backTo="/practice" />
        <TeacherMessage tone="lilac" pose="guide" eyebrow={`המשימה ${ofPerson(teacher)}`} title={title} line={line} />
        {directions && <Feedback tone="note" title="מה לנגן?"><p>{directions}</p></Feedback>}
        <SectionTitle>לפני שמתחילים</SectionTitle>
        <ol className="pipo-steps">
          <Instruction n={1} title="פתח את דף התווים" detail={homework?.bar_from ? `התחל בתיבה ${homework.bar_from}` : 'הנח את הדף על הפסנתר'} />
          <Instruction n={2} title="הנח את הטלפון ליד הפסנתר" detail="ודא שהמיקרופון לא מכוסה" />
        </ol>
        <InfoCard title="מי יקבל את הסיכום?">
          <p>בסיום יישלח דוח להורה {andToPerson(teacher)}.</p>
          <p>{teacher} תוכל גם להאזין להקלטה.</p>
        </InfoCard>
        {(error || rec.error) && <p className="error" role="alert">{error ?? rec.error}</p>}
        <Recorder state="start" label="התחלת הקלטה" onClick={rec.start} disabled={!studentId} />
        {!studentId && <p className="pipo-note is-center">החשבון לא מקושר לתלמיד/ה</p>}
      </div>
    )
  }

  if (screen === 'recording') {
    return (
      <div className="pipo-screen">
        <ScreenHeader title={title} />
        {rec.paused
          ? <TeacherMessage tone="butter" pose="paused" eyebrow={line} title="עוצרים לרגע" line="אפשר להמשיך כשתהיה מוכן" />
          : <TeacherMessage tone="lilac" pose="listening" eyebrow={line} title="אני מקשיב לך" line="נגן מהדף בקצב שלך" />}
        <Session status={rec.paused ? 'ההקלטה מושהית' : 'ההקלטה פעילה'} seconds={rec.seconds} stream={rec.stream} paused={rec.paused} />
        <Recorder state="stop" label="סיום הקלטה וניתוח" onClick={rec.stop} />
        <PipoButton variant="secondary" onClick={rec.paused ? rec.resume : rec.pause}>{rec.paused ? 'המשך הקלטה' : 'השהיה'}</PipoButton>
      </div>
    )
  }

  if (screen === 'analyzing') {
    return (
      <div className="pipo-screen is-centered">
        <ScreenHeader title={title} />
        <div className="pipo-stage" aria-live="polite">
          <Avatar state="analyzing" size={188} className="is-breathe" />
          <h2>בוא נשמע איך ניגנת</h2>
          <p>פיפו בודק את הקצב ואת הצלילים</p>
        </div>
        <Recorder state="waiting" label="" />
        <p className="pipo-note is-center">הדוח יישלח להורה {andToPerson(teacher)} בסיום הניתוח</p>
      </div>
    )
  }

  // summary
  const analysis = result && parseAnalysis(result)
  const bpm = sessionBpm(analysis)
  const played = barsPlayed(analysis, homework)
  const clean = analysis ? analysis.problem_bars.length === 0 : false
  const next = analysis?.practice_suggestions[0] ?? (result?.status === 'failed' ? result.summary : null)
  return (
    <div className="pipo-screen">
      <ScreenHeader title="סיכום התרגול" />
      <TeacherMessage tone="mint" pose={clean ? 'celebrate' : 'encourage'} eyebrow={title}
        title={`${clean ? 'כל הכבוד' : 'יופי של עבודה'}, ${firstName(user?.name)}!`}
        line={played ? `ניגנת ${played.replace(' / ', ' מתוך ')} תיבות` : analysis?.summary} />
      <MetricPair>
        <Metric tone="soft" label="זמן נגינה" value={formatClock(Math.round(analysis?.duration_seconds ?? rec.seconds))} />
        {bpm
          ? <Metric tone="butter" label="קצב ממוצע" value={`${bpm} BPM`} />
          : <Metric tone="butter" label="דיוק" value={analysis?.accuracy_percent != null ? `${Math.round(analysis.accuracy_percent)}%` : '—'} />}
      </MetricPair>
      {next && <Feedback tone="white" title="בפעם הבאה"><p>{next}</p></Feedback>}
      <MoodPicker studentId={studentId} />
      {result && (
        <>
          <SectionTitle>הדוחות נשלחו</SectionTitle>
          <div className="pipo-list">
            <RowCard title="להורה" detail="סיכום התרגול בבית" end="לצפייה" to={`/report/${result.id}?view=family`} />
            <RowCard title={toPerson(teacher)} detail="ניתוח לפי תיבות" end="לצפייה" to={`/report/${result.id}?view=teacher`} />
          </div>
        </>
      )}
      <div className="pipo-actions">
        <PipoButton variant="secondary" onClick={again}>ניסיון נוסף</PipoButton>
        <PipoButton to="/practice">חזרה לתרגילים</PipoButton>
      </div>
    </div>
  )
}
