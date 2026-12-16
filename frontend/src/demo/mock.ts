/**
 * The static demo (GitHub Pages) has no server: requests are answered from a snapshot of the seed's invented
 * studio (src/demo/snapshot.json, made by `python -m app.demo_snapshot`). Changes live in this tab only.
 * Only built in when VITE_DEMO is set; the real app never loads this file.
 */
import raw from './snapshot.json?raw'
import { tokenStore } from '../api/client'

type Role = 'teacher' | 'parent' | 'student'
type Answers = Record<string, unknown>
type Failure = { __status: number; detail?: string }

const DAY = 24 * 3600 * 1000
const TOKEN_PREFIX = 'demo-'

/**
 * The snapshot was taken on one day; move every date by whole weeks to now, so "next lesson" stays ahead and
 * the latest recording stays recent, and each lesson keeps its weekday.
 */
function load(): { accounts: Record<Role, Answers> } {
  const built = new Date(`${raw.match(/"built":"(\d{4}-\d{2}-\d{2})"/)![1]}T12:00:00`)
  const weeks = Math.floor((Date.now() - built.getTime()) / (7 * DAY))
  const shifted = weeks <= 0 ? raw : raw.replace(/"(\d{4})-(\d{2})-(\d{2})/g, (_, y, m, d) => {
    const t = new Date(Date.UTC(+y, +m - 1, +d) + weeks * 7 * DAY)
    return `"${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
  })
  return JSON.parse(shifted)
}

const data = load()
let nextId = 100000

function role(): Role | null {
  const token = tokenStore.get()
  const r = token?.startsWith(TOKEN_PREFIX) ? token.slice(TOKEN_PREFIX.length) : null
  return r === 'teacher' || r === 'parent' || r === 'student' ? r : null
}

const fail = (status: number, detail: string) => Object.assign(new Error(detail), { status })
const isFailure = (v: unknown): v is Failure => typeof v === 'object' && v !== null && '__status' in v
const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
const body = (init?: RequestInit) => (typeof init?.body === 'string' ? JSON.parse(init.body) : {})

/** Every list in the current account's answers that holds an object with this id under this path pattern. */
function eachList(answers: Answers, pathTest: RegExp, fn: (list: Record<string, unknown>[], key: string) => void) {
  for (const [key, value] of Object.entries(answers)) if (pathTest.test(key) && Array.isArray(value)) fn(value, key)
}

export async function demoRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? 'GET').toUpperCase()

  if (path === '/auth/login' && method === 'POST') {
    const { email } = body(init)
    const found = (Object.keys(data.accounts) as Role[]).find((r) => (data.accounts[r]['/auth/me'] as { email: string }).email === String(email).trim().toLowerCase())
    if (!found) throw fail(401, 'בגרסת ההדגמה נכנסים דרך הכפתורים: מורה, הורה או תלמיד/ה.')
    return { token: TOKEN_PREFIX + found, user: clone(data.accounts[found]['/auth/me']) } as T
  }
  if (path === '/auth/logout') return undefined as T
  if (path === '/auth/status') return { teacher_exists: true } as T

  const who = role()
  if (!who) throw fail(401, 'צריך להיכנס מחדש.')
  const answers = data.accounts[who]
  const [bare, query = ''] = path.split('?')
  const params = new URLSearchParams(query)

  if (method === 'GET') {
    const moods = bare.match(/^\/students\/(\d+)\/moods$/)
    if (moods) {
      const all = (answers[bare] as { day: string }[] | undefined) ?? []
      const start = params.get('start') ?? '', end = params.get('end') ?? '9999'
      return clone(all.filter((m) => m.day >= start && m.day <= end)) as T
    }
    const value = answers[path] ?? answers[bare]
    if (value === undefined) throw fail(404, 'המידע הזה לא קיים בגרסת ההדגמה.')
    if (isFailure(value)) throw fail(value.__status, value.detail ?? 'לא נמצא')
    return clone(value) as T
  }

  // ----- the few changes the demo keeps (in this tab) -----
  const mood = bare.match(/^\/students\/(\d+)\/moods\/(\d{4}-\d{2}-\d{2})$/)
  if (mood && method === 'PUT') {
    const [, sid, day] = mood
    const chosen = body(init).mood as string | null
    const key = `/students/${sid}/moods`
    const list = ((answers[key] as { day: string; mood: string }[]) ?? []).filter((m) => m.day !== day)
    if (chosen) list.push({ day, mood: chosen })
    answers[key] = list.sort((a, b) => a.day.localeCompare(b.day))
    const week = answers[`/students/${sid}/week`] as { days?: { date: string; mood?: string | null }[] } | undefined
    week?.days?.forEach((d) => { if (d.date === day) d.mood = chosen })
    return (chosen ? { day, mood: chosen } : null) as T
  }

  const homework = bare.match(/^\/homework\/(\d+)$/)
  if (homework && method === 'PATCH') {
    const id = Number(homework[1])
    let updated: Record<string, unknown> | null = null
    eachList(answers, /\/homework$/, (list) => list.forEach((h) => {
      if (h.id === id) {
        Object.assign(h, body(init))
        if (typeof h.done_reps === 'number' && typeof h.goal_reps === 'number') h.completed = h.done_reps >= h.goal_reps
        updated = h
      }
    }))
    if (!updated) throw fail(404, 'המשימה לא נמצאה')
    return clone(updated) as T
  }

  const newHomework = bare.match(/^\/students\/(\d+)\/homework$/)
  if (newHomework && method === 'POST') {
    const task = { id: nextId++, student_id: Number(newHomework[1]), lesson_id: null, assignment_id: null, bar_from: null, bar_to: null,
      tempo_bpm: null, hand: null, directions: null, due_at: null, goal_reps: 3, done_reps: 0, completed: false,
      created_at: new Date().toISOString(), ...body(init) }
    const key = `/students/${newHomework[1]}/homework`
    answers[key] = [task, ...((answers[key] as unknown[]) ?? [])]
    return clone(task) as T
  }

  if (bare === '/sessions' && method === 'POST') {
    // No analysis in the browser: the new "recording" gets the student's latest analysed result.
    const form = init?.body as FormData
    const sid = Number(form.get('student_id'))
    const key = `/sessions?student_id=${sid}`
    const list = (answers[key] as Record<string, unknown>[]) ?? []
    const latest = [...list].reverse().find((s) => s.status === 'analyzed')
    if (!latest) throw fail(400, 'בגרסת ההדגמה אין ניתוח הקלטות.')
    const session = { ...clone(latest), id: nextId++, created_at: new Date().toISOString(),
      assignment_id: Number(form.get('assignment_id')) || latest.assignment_id, homework_id: Number(form.get('homework_id')) || null }
    answers[key] = [...list, session]
    if (Array.isArray(answers['/sessions'])) (answers['/sessions'] as unknown[]).push(session)
    return clone(session) as T
  }

  throw fail(400, 'זו גרסת הדגמה: את השינוי הזה אי אפשר לשמור.')
}
