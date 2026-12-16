import { request } from './client'

export type ChatMessage = { id: number; body: string; created_at: string; sender_name: string; sender_role: 'teacher' | 'student' | 'parent'; mine: boolean }
export type Thread = { student_id: number; student_name: string; last_body: string | null; last_at: string | null; last_sender_name: string | null; unread: number }

export const messagesApi = {
  threads: () => request<Thread[]>('/messages/threads'),
  unread: () => request<{ count: number }>('/messages/unread'),
  thread: (studentId: number) => request<ChatMessage[]>(`/messages/students/${studentId}`),
  send: (studentId: number, body: string) =>
    request<ChatMessage>(`/messages/students/${studentId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }) }),
}

/** Server times are UTC; show them in Israel time. */
export const fmtWhen = (iso: string) => {
  const d = new Date(iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`)
  const sameDay = d.toDateString() === new Date().toDateString()
  return d.toLocaleString('he-IL', sameDay ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
