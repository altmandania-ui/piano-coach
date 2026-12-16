import { request } from './client'

export type TodayLesson = {
  lesson_id: number
  student_id: number
  student_name: string
  starts_at: string // local time, no timezone
  duration_minutes: number
  status: string
}

export type RecentRecording = {
  session_id: number
  student_id: number
  student_name: string
  piece_title: string
  created_at: string // UTC
  accuracy_percent: number | null
  problem_bars: number
}

export type QuietStudent = { student_id: number; student_name: string; days_since: number | null }

export type Today = {
  date: string
  lessons: TodayLesson[]
  recent_recordings: RecentRecording[]
  quiet_students: QuietStudent[]
}

export const todayApi = {
  get: () => request<Today>('/today'),
}
