export type StudentDetails = {
  name: string
  level: string | null
  age: number | null
  parent_name: string | null
  parent_phone: string | null
  notes: string | null
  lesson_price?: number | null // ₪; empty = the studio's default
  practice_goal_days?: number // the weekly goal, in practice days (default 4)
}
export type Student = StudentDetails & { id: number; family_code: string }

export type Role = 'teacher' | 'student' | 'parent'
export const ROLE_LABEL: Record<Role, string> = { teacher: 'מורה', student: 'תלמיד/ה', parent: 'הורה' }
export type Me = { id: number; name: string; email: string; role: Role; students: Student[] }
type AuthResponse = { token: string; user: Me }

const TOKEN_KEY = 'piano-coach-token'
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export type Assignment = {
  id: number
  student_id: number
  piece_title: string
  notes: string | null
  book: string | null
  pages: string | null
  reference_midi_path: string | null
  score_image_path: string | null
}

export type AssignmentChanges = Partial<Pick<Assignment, 'piece_title' | 'notes' | 'book' | 'pages'>>

/** A piece's reference score, bar by bar, for the step-by-step guide. Pitches are MIDI numbers. */
export type ScoreNote = { pitch: number; beats: number }
export type ScoreNotes = { tempo_bpm: number; bars: { bar: number; right: ScoreNote[]; left: ScoreNote[] }[] }

export type Mistake = { kind: string; bar: number | null; detail: string }

export type Analysis = {
  summary: string
  duration_seconds: number
  bar_count: number | null
  accuracy_percent: number | null
  tempo_percent: number | null
  problem_bars: number[]
  mistakes: Mistake[]
  practice_suggestions: string[]
  partial?: boolean
  concert?: Readiness
  score_bpm?: number | null // the score's tempo
  avg_bpm?: number | null // the student's average tempo
  bar_bpm?: number[] // tempo per bar, in bar order
}

export type ReadinessCheck = { key: string; label: string; ok: boolean; detail: string }
export type Readiness = {
  score: number
  level: 'ready' | 'almost' | 'not_yet' | 'no_score'
  headline: string
  checks: ReadinessCheck[]
  next_step: string
}

export type RecordingMode = 'practice' | 'concert'

export type PracticeSession = {
  id: number
  student_id: number
  assignment_id: number | null
  homework_id?: number | null
  status: 'pending' | 'analyzed' | 'failed'
  summary: string | null
  analysis_json: string | null
  accuracy_percent: number | null
  tempo_percent: number | null
  mode: 'concert' | null
  created_at: string
}

export type PieceReport = {
  assignment_id: number | null
  piece_title: string
  recordings: number
  accuracy_trend: number[]
  tempo_trend: number[]
  recurring_problem_bars: number[]
  latest_summary: string | null
  latest_suggestions: string[]
}

export type StudentReport = {
  student: Student
  total_recordings: number
  total_practice_minutes: number
  pieces: PieceReport[]
}

export type LessonStatus = 'scheduled' | 'done' | 'cancelled_by_teacher' | 'cancelled_early' | 'cancelled_late'

export type HomeworkTask = {
  id: number
  student_id: number
  lesson_id: number | null
  assignment_id: number | null
  title: string
  bar_from: number | null
  bar_to: number | null
  tempo_bpm: number | null
  goal_reps: number
  done_reps: number
  completed: boolean
  created_at: string
  hand?: string | null // "יד ימין", "יד שמאל", "שתי ידיים"
  directions?: string | null // the teacher's instructions to the student
  due_at?: string | null // local time, no timezone
}

export type Lesson = {
  id: number
  student_id: number
  starts_at: string // local time, no timezone
  duration_minutes: number
  status: LessonStatus
  learned: string | null
  private_note: string | null
  homework: HomeworkTask[]
}

export type ProgramKind = 'piece' | 'technique' | 'theory' | 'performance'
export type ProgramStatus = 'planned' | 'in_progress' | 'done'
export type ProgramItem = {
  id: number
  student_id: number
  title: string
  kind: ProgramKind
  term: string | null
  status: ProgramStatus
  notes: string | null
  position: number
}

export function parseAnalysis(s: PracticeSession): Analysis | null {
  return s.analysis_json ? (JSON.parse(s.analysis_json) as Analysis) : null
}

const FIELD_LABEL: Record<string, string> = {
  email: 'כתובת האימייל לא תקינה',
  password: 'הסיסמה צריכה להיות לפחות 8 תווים',
  name: 'חסר שם',
}

function errorMessage(detail: unknown, status: number): string {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    // FastAPI validation errors: [{ loc: ['body', 'email'], msg: ... }]
    const fields = detail.map((d: { loc?: string[] }) => d.loc?.at(-1) ?? '')
    const known = fields.map((f) => FIELD_LABEL[f]).filter(Boolean)
    if (known.length) return [...new Set(known)].join('. ')
    return 'חלק מהפרטים לא תקינים. בדקו ונסו שוב.'
  }
  return `השרת החזיר שגיאה (${status}). נסו שוב.`
}

/** The GitHub Pages build has no server: it answers from the demo snapshot (see src/demo/mock.ts). */
export const DEMO = Boolean(import.meta.env.VITE_DEMO)

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (import.meta.env.VITE_DEMO) return (await import('../demo/mock')).demoRequest<T>(path, init)
  let res: Response
  const token = tokenStore.get()
  const headers = new Headers(init?.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  try {
    res = await fetch(`/api${path}`, { ...init, headers })
  } catch {
    throw new Error('אין חיבור לשרת. בדקו שהשרת פועל ונסו שוב.')
  }
  if (res.status === 401 && token) {
    tokenStore.clear()
    window.dispatchEvent(new Event('auth:expired'))
  }
  if (res.status === 204) return undefined as T
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(errorMessage(body?.detail, res.status))
  }
  return res.json() as Promise<T>
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

const patch = (body: unknown): RequestInit => ({
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const api = {
  authStatus: () => request<{ teacher_exists: boolean }>('/auth/status'),
  register: (data: { name: string; email: string; password: string; role: Role; family_code?: string }) =>
    request<AuthResponse>('/auth/register', json(data)),
  login: (email: string, password: string) => request<AuthResponse>('/auth/login', json({ email, password })),
  me: () => request<Me>('/auth/me'),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  linkChild: (family_code: string) => request<Me>('/auth/link-child', json({ family_code })),

  listStudents: () => request<Student[]>('/students'),
  createStudent: (details: StudentDetails) => request<Student>('/students', json(details)),
  updateStudent: (id: number, details: Partial<StudentDetails>) =>
    request<Student>(`/students/${id}`, { ...json(details), method: 'PATCH' }),

  getStudent: (id: number) => request<Student>(`/students/${id}`),
  listAssignments: (studentId: number) => request<Assignment[]>(`/students/${studentId}/assignments`),
  scoreNotes: (assignmentId: number) => request<ScoreNotes>(`/assignments/${assignmentId}/notes`),
  createAssignment: (studentId: number, pieceTitle: string, notes?: string, book?: string, pages?: string) =>
    request<Assignment>('/students/assignments', json({
      student_id: studentId, piece_title: pieceTitle, notes: notes || null, book: book || null, pages: pages || null,
    })),
  updateAssignment: (assignmentId: number, changes: AssignmentChanges) =>
    request<Assignment>(`/assignments/${assignmentId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
    }),
  uploadScoreImage: (assignmentId: number, image: File) => {
    const form = new FormData()
    form.append('image', image)
    return request<Assignment>(`/assignments/${assignmentId}/score-image`, { method: 'POST', body: form })
  },
  deleteScoreImage: (assignmentId: number) =>
    request<Assignment>(`/assignments/${assignmentId}/score-image`, { method: 'DELETE' }),
  /** The page photo needs the login token, so it is fetched and shown from a local object URL. */
  scoreImageUrl: async (assignmentId: number) => {
    const res = await fetch(`/api/assignments/${assignmentId}/score-image`, {
      headers: { Authorization: `Bearer ${tokenStore.get() ?? ''}` },
    })
    if (!res.ok) throw new Error('לא הצלחנו לטעון את צילום התווים')
    return URL.createObjectURL(await res.blob())
  },
  uploadReference: (assignmentId: number, midi: File) => {
    const form = new FormData()
    form.append('midi', midi)
    return request<Assignment>(`/assignments/${assignmentId}/reference`, { method: 'POST', body: form })
  },

  listSessions: (studentId?: number) =>
    request<PracticeSession[]>(studentId ? `/sessions?student_id=${studentId}` : '/sessions'),
  uploadRecording: (studentId: number, assignmentId: number | null, audio: Blob, mode: RecordingMode = 'practice', homeworkId?: number | null) => {
    const form = new FormData()
    form.append('student_id', String(studentId))
    if (assignmentId) form.append('assignment_id', String(assignmentId))
    if (homeworkId) form.append('homework_id', String(homeworkId))
    if (mode === 'concert') form.append('mode', 'concert')
    // Chrome/Firefox record webm, Safari records mp4.
    const ext = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('ogg') ? 'ogg' : 'webm'
    form.append('audio', audio, `recording.${ext}`)
    return request<PracticeSession>('/sessions', { method: 'POST', body: form })
  },

  getReport: (studentId: number) => request<StudentReport>(`/students/${studentId}/report`),

  listLessons: (studentId: number) => request<Lesson[]>(`/students/${studentId}/lessons`),
  createLesson: (studentId: number, data: Partial<Lesson>) => request<Lesson>(`/students/${studentId}/lessons`, json(data)),
  updateLesson: (id: number, data: Partial<Lesson>) => request<Lesson>(`/lessons/${id}`, patch(data)),
  deleteLesson: (id: number) => request<void>(`/lessons/${id}`, { method: 'DELETE' }),

  listHomework: (studentId: number) => request<HomeworkTask[]>(`/students/${studentId}/homework`),
  createHomework: (studentId: number, data: Partial<HomeworkTask>) => request<HomeworkTask>(`/students/${studentId}/homework`, json(data)),
  updateHomework: (id: number, data: Partial<HomeworkTask>) => request<HomeworkTask>(`/homework/${id}`, patch(data)),
  deleteHomework: (id: number) => request<void>(`/homework/${id}`, { method: 'DELETE' }),
  drillFromRecording: (sessionId: number) => request<HomeworkTask>(`/sessions/${sessionId}/drill`, { method: 'POST' }),

  listProgram: (studentId: number) => request<ProgramItem[]>(`/students/${studentId}/program`),
  createProgramItem: (studentId: number, data: Partial<ProgramItem>) => request<ProgramItem>(`/students/${studentId}/program`, json(data)),
  updateProgramItem: (id: number, data: Partial<ProgramItem>) => request<ProgramItem>(`/program/${id}`, patch(data)),
  deleteProgramItem: (id: number) => request<void>(`/program/${id}`, { method: 'DELETE' }),
}
