import type { Permission, RoleKey } from '@wassel/shared'

export interface AuthContext {
  userId: string
  companyId: string
  email: string
  firstName: string | null
  lastName: string | null
  roles: RoleKey[]
  permissions: Permission[]
  driverId: string | null
  clientId: string | null
  company: { slug: string; name: string; logoUrl: string | null; primaryColor: string; secondaryColor: string }
  sessionId: string
  ip?: string
}

export const isDriver = (ctx: AuthContext) => ctx.roles.includes('DRIVER') && !ctx.roles.some((r) => r === 'COMPANY_ADMIN' || r === 'DISPATCHER')
export const isClientRole = (ctx: AuthContext) => ctx.roles.includes('CLIENT') && !!ctx.clientId && !ctx.roles.some((r) => r === 'COMPANY_ADMIN' || r === 'DISPATCHER' || r === 'FINANCE')
