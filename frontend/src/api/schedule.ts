import { request } from './client'

/** Weekday 0=Sunday … 6=Saturday; times are minutes from midnight (local Israel time). */
export type TimeWindow = { weekday: number; start_min: number; end_min: number }
export type Slot = { student_id: number; student_name: string; weekday: number; start_min: number; end_min: number; locked: boolean; label: string }
export type Proposal = { slots: Slot[]; unplaced: { student_id: number; student_name: string; reason: string }[] }
export type YearSettings = { year_start: string | null; year_end: string | null; buffer_minutes: number }
export type Holiday = { id: number; name: string; start_date: string; end_date: string }

export const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
export const fmtTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const scheduleApi = {
  getAvailability: (studentId: number) => request<TimeWindow[]>(`/students/${studentId}/availability`),
  setAvailability: (studentId: number, w: TimeWindow[]) => request<TimeWindow[]>(`/students/${studentId}/availability`, send('PUT', w)),
  getHours: () => request<TimeWindow[]>('/schedule/hours'),
  setHours: (w: TimeWindow[]) => request<TimeWindow[]>('/schedule/hours', send('PUT', w)),
  getSettings: () => request<YearSettings>('/schedule/settings'),
  setSettings: (s: YearSettings) => request<YearSettings>('/schedule/settings', send('PUT', s)),
  listHolidays: () => request<Holiday[]>('/schedule/holidays'),
  addHoliday: (h: Omit<Holiday, 'id'>) => request<Holiday>('/schedule/holidays', send('POST', h)),
  deleteHoliday: (id: number) => request<void>(`/schedule/holidays/${id}`, { method: 'DELETE' }),
  solve: () => request<Proposal>('/schedule/solve', { method: 'POST' }),
  weekly: () => request<Slot[]>('/schedule/weekly'),
  saveWeekly: (slots: { student_id: number; weekday: number; start_min: number; locked?: boolean }[]) =>
    request<Slot[]>('/schedule/weekly', send('PUT', slots)),
  generateYear: () => request<{ created: number }>('/schedule/generate-year', { method: 'POST' }),
}
