import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, tokenStore, type Me } from '../../api/client'
import { AuthContext, type AuthState } from './useAuth'


export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null)
  const [loading, setLoading] = useState(() => tokenStore.get() !== null)

  useEffect(() => {
    if (tokenStore.get()) {
      api.me().then(setUser).catch(() => setUser(null)).finally(() => setLoading(false))
    }
    const expired = () => setUser(null)
    window.addEventListener('auth:expired', expired)
    return () => window.removeEventListener('auth:expired', expired)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email, password)
    tokenStore.set(res.token)
    setUser(res.user)
  }, [])

  const register = useCallback(async (data: Parameters<AuthState['register']>[0]) => {
    const res = await api.register(data)
    tokenStore.set(res.token)
    setUser(res.user)
  }, [])

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined)
    tokenStore.clear()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, setUser }}>{children}</AuthContext.Provider>
  )
}
