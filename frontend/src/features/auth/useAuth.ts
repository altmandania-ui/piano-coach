import { createContext, useContext } from 'react'
import type { Me, Role } from '../../api/client'

export type AuthState = {
  user: Me | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (data: { name: string; email: string; password: string; role: Role; family_code?: string }) => Promise<void>
  logout: () => Promise<void>
  setUser: (u: Me) => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
