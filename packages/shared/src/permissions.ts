/** Catalogue des permissions et rôles — source unique pour le seed, l'inscription et le frontend. */

export const PERMISSIONS = [
  'shipments.read',
  'shipments.create',
  'shipments.update',
  'shipments.assign',
  'shipments.delete',
  'clients.read',
  'clients.manage',
  'drivers.read',
  'drivers.manage',
  'finance.read',
  'finance.manage',
  'users.read',
  'users.manage',
  'company.manage',
  'audit.read',
  'dashboard.read',
  'planning.read',
  'planning.manage',
  'tracking.read',
  'tracking.report',
  'alerts.read',
] as const

export type Permission = (typeof PERMISSIONS)[number]

export const ROLE_KEYS = ['COMPANY_ADMIN', 'DISPATCHER', 'FINANCE', 'DRIVER', 'CLIENT'] as const
export type RoleKey = (typeof ROLE_KEYS)[number]

export const ROLE_LABELS: Record<RoleKey, string> = {
  COMPANY_ADMIN: 'Administration',
  DISPATCHER: 'Dispatcher',
  FINANCE: 'Finance',
  DRIVER: 'Livreur',
  CLIENT: 'Boutique',
}

export const ROLE_PERMISSIONS: Record<RoleKey, readonly Permission[]> = {
  COMPANY_ADMIN: PERMISSIONS,
  DISPATCHER: [
    'shipments.read', 'shipments.create', 'shipments.update', 'shipments.assign',
    'clients.read', 'drivers.read', 'dashboard.read', 'planning.read', 'planning.manage', 'tracking.read', 'alerts.read',
  ],
  FINANCE: ['shipments.read', 'clients.read', 'drivers.read', 'finance.read', 'finance.manage', 'dashboard.read', 'alerts.read'],
  DRIVER: ['shipments.read', 'shipments.update', 'planning.manage', 'tracking.report'],
  CLIENT: ['shipments.read', 'shipments.create', 'finance.read'],
}

/** Page d'accueil après connexion selon le rôle principal. */
export function homePathForRole(role: RoleKey | string | undefined, slug: string): string {
  if (role === 'DRIVER') return `/c/${slug}/driver`
  if (role === 'CLIENT') return `/c/${slug}/dashboard`
  return `/c/${slug}/dashboard`
}
