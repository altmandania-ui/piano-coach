import { request } from './client'

/** How practising felt, as the child marks it after practising. */
export type Mood = 'great' | 'happy' | 'tired' | 'confused' | 'hard'
export type MoodDay = { day: string; mood: Mood }

const json = (body: unknown) => ({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export const moodApi = {
  list: (studentId: number, start: string, end: string) =>
    request<MoodDay[]>(`/students/${studentId}/moods?start=${start}&end=${end}`),
  set: (studentId: number, day: string, mood: Mood | null) => request<MoodDay | null>(`/students/${studentId}/moods/${day}`, json({ mood })),
}

/** The order the faces are offered in, from best to hardest, with the word under each. */
export const MOODS: { mood: Mood; label: string }[] = [
  { mood: 'great', label: 'מעולה' },
  { mood: 'happy', label: 'כיף' },
  { mood: 'tired', label: 'עייף' },
  { mood: 'confused', label: 'מבלבל' },
  { mood: 'hard', label: 'קשה' },
]

export const moodLabel = (m: Mood) => MOODS.find((x) => x.mood === m)?.label ?? ''

/** "2026-12-16" in local time (not UTC: late in the evening it is still today here). */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
