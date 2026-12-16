import { request } from './client'

export type PracticeReport = {
  session_id: number
  status: string
  student_name: string
  teacher_name: string
  piece_title: string
  bars_label: string | null
  created_at: string
  duration_seconds: number | null
  avg_bpm: number | null
  target_bpm: number | null
  bar_count: number | null
  bars_played: number | null
  bar_bpm: number[]
  slow_bars: number[]
  accuracy_percent: number | null
  partial: boolean
  student_headline: string
  student_line: string
  next_time: string
  parent_succeeded: string
  parent_help: string
  teacher_next_lesson: string
  next_lesson_at: string | null
}

export const reportApi = {
  get: (sessionId: number) => request<PracticeReport>(`/sessions/${sessionId}/report`),
  teacherName: () => request<{ name: string }>('/studio/teacher').then((r) => r.name),
}
