import { request, tokenStore } from './client'

export type HomeworkIdea = { title: string; goal_reps: number }
export type LessonDraft = { learned: string; needs: string[]; homework: HomeworkIdea[]; private_note: string | null }

export type RecordingState = {
  lesson_id: number
  student_id: number
  student_name: string
  starts_at: string // local time
  has_recording: boolean
  summary_status: 'draft' | 'no_key' | 'failed' | 'approved' | null
  draft: LessonDraft | null
  error: string | null
  ai_available: boolean
}

export type Need = { kind: string; severity: 'high' | 'medium' | 'low'; text: string; tab: string | null }
export type StudentNeeds = { student_id: number; student_name: string; attention: number; needs: Need[] }

export const lessonRecordingApi = {
  state: (lessonId: number) => request<RecordingState>(`/lessons/${lessonId}/recording`),
  upload: (lessonId: number, audio: Blob) => {
    const form = new FormData()
    const ext = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('ogg') ? 'ogg' : 'webm'
    form.append('audio', audio, `lesson.${ext}`)
    return request<RecordingState>(`/lessons/${lessonId}/recording`, { method: 'POST', body: form })
  },
  retry: (lessonId: number) => request<RecordingState>(`/lessons/${lessonId}/summary/retry`, { method: 'POST' }),
  approve: (lessonId: number, draft: LessonDraft) =>
    request<RecordingState>(`/lessons/${lessonId}/summary/approve`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
    }),
  /** The audio needs the login token, so it is fetched and played from a local object URL. */
  audioUrl: async (lessonId: number) => {
    const res = await fetch(`/api/lessons/${lessonId}/recording/audio`, {
      headers: { Authorization: `Bearer ${tokenStore.get() ?? ''}` },
    })
    if (!res.ok) throw new Error('לא הצלחנו לטעון את ההקלטה')
    return URL.createObjectURL(await res.blob())
  },
  studentNeeds: (studentId: number) => request<StudentNeeds>(`/students/${studentId}/needs`),
  classNeeds: () => request<StudentNeeds[]>('/needs'),
}
