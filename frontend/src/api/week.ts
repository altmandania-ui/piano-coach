import { request, tokenStore } from './client'
import type { Mood } from './moods'

export type WeekDay = { date: string; practised: boolean; recordings: number; mood?: Mood | null }
export type BeforeAfter = {
  assignment_id: number
  piece_title: string
  first_session_id: number
  first_at: string
  first_accuracy: number
  latest_session_id: number
  latest_at: string
  latest_accuracy: number
}
export type Week = {
  days: WeekDay[]
  practice_days: number
  practice_goal_days?: number
  streak: number
  homework_open: number
  homework_reps_done: number
  homework_reps_goal: number
  last_lesson_at: string | null
  last_lesson_learned: string | null
  next_lesson_at: string | null
  progress: BeforeAfter[]
}

export const weekApi = {
  get: (studentId: number) => request<Week>(`/students/${studentId}/week`),
  /** Recordings need the login token, so they are fetched and played from a local object URL. */
  recordingUrl: async (sessionId: number) => {
    const res = await fetch(`/api/sessions/${sessionId}/audio`, { headers: { Authorization: `Bearer ${tokenStore.get() ?? ''}` } })
    if (!res.ok) throw new Error('לא הצלחנו לטעון את ההקלטה')
    return URL.createObjectURL(await res.blob())
  },
}
