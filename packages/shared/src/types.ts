import type { Permission, RoleKey } from './permissions'

export interface Branding {
  primaryColor: string
  secondaryColor: string
  logoUrl: string | null
  companyName: string
}

export const DEFAULT_BRANDING: Branding = {
  primaryColor: '#101D35',
  secondaryColor: '#16B8A6',
  logoUrl: null,
  companyName: 'WASSEL PRO',
}

export interface SessionUser {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  companyId: string
  companySlug: string
  companyName: string
  roles: RoleKey[]
  permissions: Permission[]
  branding: Branding
  driverId?: string | null
  clientId?: string | null
}

export interface Paginated<T> {
  data: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}
