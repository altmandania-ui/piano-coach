export type Student = { id: number; name: string; level: string | null }
export type PracticeSession = {
  id: number
  student_id: number
  status: 'pending' | 'analyzed' | 'failed'
  summary: string | null
  mistakes_json: string | null
  created_at: string
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, init)
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
  return res.json() as Promise<T>
}

export const api = {
  listStudents: () => request<Student[]>('/students'),
  createStudent: (name: string, level?: string) =>
    request<Student>('/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, level: level || null }),
    }),
  listSessions: (studentId?: number) =>
    request<PracticeSession[]>(studentId ? `/sessions?student_id=${studentId}` : '/sessions'),
  uploadRecording: (studentId: number, audio: Blob) => {
    const form = new FormData()
    form.append('student_id', String(studentId))
    form.append('audio', audio, 'recording.webm')
    return request<PracticeSession>('/sessions', { method: 'POST', body: form })
  },
}
