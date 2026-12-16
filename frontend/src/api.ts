export type Student = { id: number; name: string; level: string | null }

export type Assignment = {
  id: number
  student_id: number
  piece_title: string
  notes: string | null
  reference_midi_path: string | null
}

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
}

export type PracticeSession = {
  id: number
  student_id: number
  assignment_id: number | null
  status: 'pending' | 'analyzed' | 'failed'
  summary: string | null
  analysis_json: string | null
  accuracy_percent: number | null
  tempo_percent: number | null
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

export function parseAnalysis(s: PracticeSession): Analysis | null {
  return s.analysis_json ? (JSON.parse(s.analysis_json) as Analysis) : null
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, init)
  } catch {
    throw new Error('אין חיבור לשרת. בדקו שהשרת פועל ונסו שוב.')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(typeof body?.detail === 'string' ? body.detail : `השרת החזיר שגיאה (${res.status}). נסו שוב.`)
  }
  return res.json() as Promise<T>
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const api = {
  listStudents: () => request<Student[]>('/students'),
  createStudent: (name: string, level?: string) => request<Student>('/students', json({ name, level: level || null })),

  listAssignments: (studentId: number) => request<Assignment[]>(`/students/${studentId}/assignments`),
  createAssignment: (studentId: number, pieceTitle: string, notes?: string) =>
    request<Assignment>('/students/assignments', json({ student_id: studentId, piece_title: pieceTitle, notes: notes || null })),
  uploadReference: (assignmentId: number, midi: File) => {
    const form = new FormData()
    form.append('midi', midi)
    return request<Assignment>(`/assignments/${assignmentId}/reference`, { method: 'POST', body: form })
  },

  listSessions: (studentId?: number) =>
    request<PracticeSession[]>(studentId ? `/sessions?student_id=${studentId}` : '/sessions'),
  uploadRecording: (studentId: number, assignmentId: number | null, audio: Blob) => {
    const form = new FormData()
    form.append('student_id', String(studentId))
    if (assignmentId) form.append('assignment_id', String(assignmentId))
    // Chrome/Firefox record webm, Safari records mp4.
    const ext = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('ogg') ? 'ogg' : 'webm'
    form.append('audio', audio, `recording.${ext}`)
    return request<PracticeSession>('/sessions', { method: 'POST', body: form })
  },

  getReport: (studentId: number) => request<StudentReport>(`/students/${studentId}/report`),
}
