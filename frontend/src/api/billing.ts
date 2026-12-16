import { request } from './client'

export type FamilyStudent = { id: number; name: string; lesson_price: number }
export type Family = {
  key: number
  students: FamilyStudent[]
  parent_names: string[]
  charged: number
  paid: number
  balance: number // positive: the family owes; negative: paid ahead
}
export type LedgerEntry = {
  kind: 'charge' | 'payment'
  on: string
  student_id: number
  student_name: string
  description: string
  amount: number
  payment_id: number | null
}
export type Ledger = { family: Family; entries: LedgerEntry[] }
export type PaymentMethod = 'cash' | 'bit' | 'transfer' | 'other'
export const METHOD_LABEL: Record<PaymentMethod, string> = { cash: 'מזומן', bit: 'ביט', transfer: 'העברה בנקאית', other: 'אחר' }
export type CancelResult = { lesson_id: number; status: string; charged: number | null }

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const billingApi = {
  cancelLesson: (lessonId: number) => request<CancelResult>(`/lessons/${lessonId}/cancel`, { method: 'POST' }),
  families: () => request<Family[]>('/billing/families'),
  ledger: (studentId: number) => request<Ledger>(`/billing/students/${studentId}/ledger`),
  addPayment: (p: { student_id: number; amount: number; paid_on: string; method: PaymentMethod; note?: string | null }) =>
    request<unknown>('/billing/payments', send('POST', p)),
  deletePayment: (id: number) => request<void>(`/billing/payments/${id}`, { method: 'DELETE' }),
  getSettings: () => request<{ default_lesson_price: number }>('/billing/settings'),
  setSettings: (default_lesson_price: number) =>
    request<{ default_lesson_price: number }>('/billing/settings', send('PUT', { default_lesson_price })),
}

export const shekels = (n: number) => `₪${Math.abs(n).toLocaleString('he-IL')}`
export const familyName = (f: Family) => f.students.map((s) => s.name).join(' ו')

/** Today's date in Israel as YYYY-MM-DD, whatever the device's timezone. */
export const israelToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
