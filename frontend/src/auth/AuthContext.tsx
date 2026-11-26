import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { login as apiLogin, logout as apiLogout, refreshSession, setSessionListener } from '../api/client'
import type { Role, User } from '../api/types'

interface AuthState {
  user: User | null
  ready: boolean
  login: (userName: string, password: string) => Promise<User>
  logout: () => Promise<void>
  can: (...roles: Role[]) => boolean
  setUser: (u: User | null) => void
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setSessionListener(setUser)
    // Sayfa yenilendiğinde httpOnly çerezdeki yenileme anahtarıyla oturumu geri yükle.
    refreshSession().finally(() => setReady(true))
  }, [])

  const value: AuthState = {
    user,
    ready,
    login: apiLogin,
    logout: apiLogout,
    can: (...roles) => !!user && roles.includes(user.role),
    setUser,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('AuthProvider eksik')
  return v
}

export const roleLabel: Record<Role, string> = { Admin: 'Yönetici', Staff: 'Görevli', Viewer: 'İzleyici' }
