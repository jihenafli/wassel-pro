import { SHIPMENT_STATUS_LABELS, formatDT, type ShipmentStatus } from '@wassel/shared'

export { formatDT }
export const money = (millimes?: number | null) => formatDT(Number(millimes ?? 0))

export const dateTime = (v?: string | null) => (v ? new Intl.DateTimeFormat('fr-TN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v)) : '—')
export const dateOnly = (v?: string | null) => (v ? new Intl.DateTimeFormat('fr-TN', { dateStyle: 'medium' }).format(new Date(v)) : '—')
export const shortDay = (v: string) => new Intl.DateTimeFormat('fr-TN', { day: '2-digit', month: 'short' }).format(new Date(v))

export const statusLabel = (s?: string) => SHIPMENT_STATUS_LABELS[s as ShipmentStatus] ?? s ?? '—'

/** Teinte par statut : point + fond léger. Le libellé porte toujours le sens (pas uniquement la couleur). */
export const STATUS_TONE: Record<string, { dot: string; chip: string }> = {
  CREATED: { dot: 'bg-slate-400', chip: 'bg-slate-100 text-slate-700' },
  PICKED_UP: { dot: 'bg-sky-500', chip: 'bg-sky-50 text-sky-800' },
  AT_WAREHOUSE: { dot: 'bg-indigo-500', chip: 'bg-indigo-50 text-indigo-800' },
  OUT_FOR_DELIVERY: { dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-800' },
  DELIVERED: { dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-800' },
  DELIVERY_FAILED: { dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-800' },
  RETURNED: { dot: 'bg-orange-500', chip: 'bg-orange-50 text-orange-800' },
  CANCELLED: { dot: 'bg-zinc-400', chip: 'bg-zinc-100 text-zinc-600' },
}

export function hexToRgbTriplet(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return '16 29 53'
  const n = parseInt(m[1], 16)
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`
}

export const fullName = (first?: string | null, last?: string | null) => [first, last].filter(Boolean).join(' ')
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'W'
