import { randomInt } from 'crypto'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sans I, O, 0, 1 (lisibilité sur étiquette)

/** Suffixe aléatoire non prévisible (empêche l'énumération des numéros de suivi). */
export function randomSuffix(length = 6): string {
  let out = ''
  for (let i = 0; i < length; i += 1) out += ALPHABET[randomInt(ALPHABET.length)]
  return out
}

export function slugify(input: string): string {
  return input.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'societe'
}

export const fullName = (first?: string | null, last?: string | null) => [first, last].filter(Boolean).join(' ')

export function clampPage(page: unknown, pageSize: unknown, maxSize = 100) {
  const p = Math.max(1, parseInt(String(page ?? '1'), 10) || 1)
  const s = Math.min(maxSize, Math.max(1, parseInt(String(pageSize ?? '20'), 10) || 20))
  return { page: p, pageSize: s, offset: (p - 1) * s }
}

/** Date du jour en Tunisie (AAAA-MM-JJ). Toute « journée » de l'application suit le fuseau de la société, jamais l'UTC. */
export const todayTunis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date())
export const shiftDay = (day: string, delta: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + delta); return d.toISOString().slice(0, 10) }
