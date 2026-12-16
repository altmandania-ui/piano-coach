import { request } from './client'

export type CalendarSettings = {
  feed_path: string
  lesson_alarm_minutes: number | null
  practice_days: number[]
  practice_time: string | null
}
export type CalendarSettingsIn = Omit<CalendarSettings, 'feed_path'>

const json = (method: string, body?: unknown): RequestInit => ({
  method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
})

export const calendarApi = {
  get: () => request<CalendarSettings>('/calendar/settings'),
  save: (s: CalendarSettingsIn) => request<CalendarSettings>('/calendar/settings', json('PUT', s)),
  reset: () => request<CalendarSettings>('/calendar/reset', { method: 'POST' }),
}
