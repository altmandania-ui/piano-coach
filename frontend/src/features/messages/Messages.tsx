import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { fmtWhen, messagesApi, type ChatMessage, type Thread } from '../../api/messages'
import { api, ROLE_LABEL } from '../../api/client'
import { useAuth } from '../auth/useAuth'

const POLL_MS = 10_000

function ThreadList({ threads }: { threads: Thread[] }) {
  return (
    <ul className="thread-list">
      {threads.map((t) => (
        <li key={t.student_id}>
          <Link to={`/messages/${t.student_id}`} className={t.unread ? 'unread' : ''}>
            <span className="avatar" aria-hidden="true">{t.student_name.trim().charAt(0)}</span>
            <span className="thread-text">
              <strong>{t.student_name}</strong>
              <span className="muted small thread-last">
                {t.last_body ? `${t.last_sender_name}: ${t.last_body}` : 'עוד אין הודעות'}
              </span>
            </span>
            <span className="thread-meta">
              {t.last_at && <time className="muted small">{fmtWhen(t.last_at)}</time>}
              {t.unread > 0 && <span className="badge" aria-label={`${t.unread} הודעות חדשות`}>{t.unread}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Conversation({ studentId, title, backTo }: { studentId: number; title: string; backTo?: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const load = useCallback(() => {
    messagesApi.thread(studentId).then((m) => { setMessages(m); setError(null) }).catch((e) => setError(e.message))
  }, [studentId])

  useEffect(() => {
    load()
    const timer = setInterval(load, POLL_MS)
    return () => clearInterval(timer)
  }, [load])

  const lastId = messages.at(-1)?.id
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [lastId])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (!draft.trim()) return
    setSending(true)
    try {
      const sent = await messagesApi.send(studentId, draft)
      setMessages((prev) => [...prev, sent])
      setDraft('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="page narrow-page conversation">
      {backTo && <Link className="back" to={backTo}>כל השיחות</Link>}
      <h1>{title}</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {messages.length === 0 && <p className="muted">עוד אין הודעות. כתבו את הראשונה.</p>}
      <ol className="bubbles" aria-live="polite">
        {messages.map((m) => (
          <li key={m.id} className={`bubble ${m.mine ? 'mine' : 'theirs'}`}>
            {!m.mine && <span className="bubble-sender">{m.sender_name} · {ROLE_LABEL[m.sender_role]}</span>}
            <p>{m.body}</p>
            <time>{fmtWhen(m.created_at)}</time>
          </li>
        ))}
      </ol>
      <div ref={endRef} />
      <form className="compose" onSubmit={send}>
        <label className="visually-hidden" htmlFor="compose">הודעה</label>
        <textarea id="compose" rows={2} maxLength={2000} value={draft} placeholder="כתיבת הודעה…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} />
        <button className="btn primary" disabled={sending || !draft.trim()}>שליחה</button>
      </form>
    </div>
  )
}

/** Teacher: every student's conversation. Family: their children's (straight into it when there is only one). */
export default function Messages() {
  const { user } = useAuth()
  const { studentId } = useParams()
  const [threads, setThreads] = useState<Thread[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [studentName, setStudentName] = useState<string | null>(null)

  useEffect(() => {
    if (studentId && user?.role === 'teacher') api.getStudent(Number(studentId)).then((s) => setStudentName(s.name)).catch(() => undefined)
  }, [studentId, user?.role])

  useEffect(() => {
    if (studentId) return
    const load = () => messagesApi.threads().then(setThreads).catch((e) => setError(e.message))
    load()
    const timer = setInterval(load, POLL_MS)
    return () => clearInterval(timer)
  }, [studentId])

  if (!user) return null
  const isTeacher = user.role === 'teacher'

  if (studentId) {
    const id = Number(studentId)
    const name = user.students.find((s) => s.id === id)?.name
    const title = isTeacher ? `שיחה עם המשפחה של ${studentName ?? '…'}` : `שיחה עם המורה${name && user.students.length > 1 ? ` (${name})` : ''}`
    const backTo = isTeacher || user.students.length > 1 ? '/messages' : undefined
    return <Conversation key={id} studentId={id} title={title} backTo={backTo} />
  }

  if (!isTeacher && user.students.length === 1) return <Navigate to={`/messages/${user.students[0].id}`} replace />

  return (
    <div className="page narrow-page">
      <h1>הודעות</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {threads && threads.length === 0 && <p className="muted">עוד אין שיחות.</p>}
      {threads && <ThreadList threads={threads} />}
    </div>
  )
}
