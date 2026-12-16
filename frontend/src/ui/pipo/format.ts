import { parseAnalysis, type Analysis, type HomeworkTask, type PracticeSession } from '../../api/client'

/** "00:42" */
export const formatClock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/** The open task a screen follows: the newest one with a tempo goal, else the newest open one. */
export function currentTask(homework: HomeworkTask[]): HomeworkTask | null {
  const open = homework.filter((h) => !h.completed).sort((a, b) => b.created_at.localeCompare(a.created_at))
  return open.find((h) => h.tempo_bpm) ?? open[0] ?? null
}

/** Joins the short facts of a line the way the design does: "תיבות 1 עד 4  ·  יד ימין". */
export const dots = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join('  ·  ')

export function barsLabel(h: Pick<HomeworkTask, 'bar_from' | 'bar_to'>): string | null {
  if (h.bar_from && h.bar_to && h.bar_to !== h.bar_from) return `תיבות ${h.bar_from} עד ${h.bar_to}`
  if (h.bar_from) return `תיבה ${h.bar_from}`
  return null
}

/** "תיבות 1 עד 4  ·  יד ימין" */
export const taskLine = (h: HomeworkTask) => dots(barsLabel(h), h.hand)

const parse = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)

/** "יום שני" */
export const weekday = (iso: string) => parse(iso).toLocaleDateString('he-IL', { weekday: 'long' })
/** "16.12" */
export const dayMonth = (iso: string) => { const d = parse(iso); return `${d.getDate()}.${d.getMonth() + 1}` }
/** "16:00" */
export const hhmm = (iso: string) => parse(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
/** "יום שני, 21.12" */
export const dayAndDate = (iso: string) => `${weekday(iso)}, ${dayMonth(iso)}`
/** "יום שני, 21.12 בשעה 16:00" */
export const dueLong = (iso: string) => `${dayAndDate(iso)} בשעה ${hhmm(iso)}`
/** "עד יום שני" */
export const dueShort = (iso: string) => `עד ${weekday(iso)}`

/** "היום בשעה 16:30" / "אתמול בשעה …" / "יום רביעי, 16.12" */
export function when(iso: string): string {
  const d = parse(iso)
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000)
  if (days === 0) return `היום בשעה ${hhmm(iso)}`
  if (days === 1) return `אתמול בשעה ${hhmm(iso)}`
  return dayAndDate(iso)
}

export function greeting(hour = new Date().getHours()): string {
  if (hour >= 5 && hour < 12) return 'בוקר טוב'
  if (hour >= 12 && hour < 17) return 'צהריים טובים'
  if (hour >= 17 && hour < 22) return 'ערב טוב'
  return 'לילה טוב'
}

export const firstName = (name?: string | null) => (name ?? '').trim().split(/\s+/)[0] ?? ''

/** "18 שניות" / "1:05 דקות" */
export function lengthLabel(seconds: number | null | undefined): string | null {
  if (!seconds) return null
  const s = Math.round(seconds)
  return s < 60 ? `${s} שניות` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} דקות`
}

/** The student's average tempo for a recording, in BPM, when the analysis knows it. */
export function sessionBpm(a: Analysis | null): number | null {
  if (!a) return null
  if (a.avg_bpm) return Math.round(a.avg_bpm)
  if (a.score_bpm && a.tempo_percent) return Math.round(a.score_bpm * a.tempo_percent / 100)
  return null
}

export type Analysed = { session: PracticeSession; analysis: Analysis | null; bpm: number | null }

/** Sessions oldest-first with their parsed analysis and tempo. */
export function analysed(sessions: PracticeSession[]): Analysed[] {
  return [...sessions]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((session) => { const analysis = parseAnalysis(session); return { session, analysis, bpm: sessionBpm(analysis) } })
}

/** Bars with notes heard: "4 / 4", from the bar count and the bars with mistakes. */
export function barsPlayed(a: Analysis | null, h?: HomeworkTask | null): string | null {
  if (!a) return null
  const from = h?.bar_from ?? 1
  const to = h?.bar_to ?? a.bar_count
  if (!to) return null
  const total = to - from + 1
  const bad = new Set(a.mistakes.filter((m) => m.kind === 'missed_or_wrong_note' && m.bar && m.bar >= from && m.bar <= to).map((m) => m.bar))
  return `${total - bad.size} / ${total}`
}

/** "לילנה", but "למורה" (not "להמורה") while the name is unknown. */
export const toPerson = (name: string) => (name === 'המורה' ? 'למורה' : `ל${name}`)
/** "של ילנה" / "של המורה" */
export const ofPerson = (name: string) => `של ${name}`
/** "ולילנה" / "ולמורה" */
export const andToPerson = (name: string) => `ו${toPerson(name)}`
