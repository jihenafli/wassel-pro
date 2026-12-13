'use client'

import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Permission, SessionUser } from '@wassel/shared'
import { ApiError, get, post } from './api'
import { hexToRgbTriplet } from './format'

interface SessionValue {
  user: SessionUser
  can: (p: Permission) => boolean
  logout: () => Promise<void>
}
const Ctx = createContext<SessionValue | null>(null)

export const useSession = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSession doit être utilisé dans <SessionProvider>')
  return v
}

/** Charge la session (cookie HTTP-only) et applique le branding de la société via variables CSS. */
export function useMe() {
  return useQuery<SessionUser, ApiError>({ queryKey: ['me'], queryFn: () => get<SessionUser>('/auth/me'), retry: false, staleTime: 60_000 })
}

export function applyBranding(primary: string, secondary: string) {
  const root = document.documentElement
  root.style.setProperty('--brand-primary', primary)
  root.style.setProperty('--brand-secondary', secondary)
  root.style.setProperty('--brand-primary-rgb', hexToRgbTriplet(primary))
  root.style.setProperty('--brand-secondary-rgb', hexToRgbTriplet(secondary))
}

export function SessionProvider({ user, children }: { user: SessionUser; children: ReactNode }) {
  const qc = useQueryClient()
  useEffect(() => { applyBranding(user.branding.primaryColor, user.branding.secondaryColor) }, [user.branding.primaryColor, user.branding.secondaryColor])
  const value: SessionValue = {
    user,
    can: (p) => user.permissions.includes(p),
    logout: async () => { try { await post('/auth/logout') } finally { qc.clear(); window.location.assign('/login') } },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
