'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'

const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const DAYS = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di']

/** Date du jour en Tunisie au format AAAA-MM-JJ (le fuseau de la société, pas celui du téléphone). */
export const todayTunis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date())
export const monthKey = (d: string) => d.slice(0, 7)
export const addMonths = (ym: string, delta: number) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + delta, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}` }
export const longDate = (d: string) => new Intl.DateTimeFormat('fr-TN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))

interface Props { month: string; selected: string; marks?: Record<string, number>; onSelect: (d: string) => void; onMonth: (ym: string) => void }

/** Calendrier mensuel (semaine du lundi au dimanche). Un point + nombre signale les jours qui ont un planning. */
export function Calendar({ month, selected, marks = {}, onSelect, onMonth }: Props) {
  const [y, m] = month.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1, 1)); const lead = (first.getUTCDay() + 6) % 7
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate(); const today = todayTunis()
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
  return (
    <div className="select-none">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-xl font-extrabold">{MONTHS[m - 1]} {y}</h2>
        <div className="flex gap-1">
          <button onClick={() => onMonth(addMonths(month, -1))} aria-label="Mois précédent" className="rounded-xl border border-line p-2 hover:bg-paper"><ChevronLeft className="h-5 w-5" /></button>
          <button onClick={() => onMonth(addMonths(month, 1))} aria-label="Mois suivant" className="rounded-xl border border-line p-2 hover:bg-paper"><ChevronRight className="h-5 w-5" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-xs font-bold text-brand-accent">{DAYS.map((d) => <span key={d} className="py-2">{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1 text-center" role="grid" aria-label={`${MONTHS[m - 1]} ${y}`}>
        {cells.map((d, i) => d === null ? <span key={`e${i}`} /> : (
          <button key={d} role="gridcell" aria-selected={d === selected} aria-label={longDate(d)} onClick={() => onSelect(d)}
            className={cn('relative mx-auto flex h-11 w-11 flex-col items-center justify-center rounded-full text-sm font-semibold transition',
              d === selected ? 'bg-brand text-white' : d === today ? 'ring-2 ring-brand-accent' : 'hover:bg-paper', d < today && d !== selected && 'text-mute')}>
            {Number(d.slice(8))}
            {marks[d] ? <span className={cn('absolute -bottom-0.5 rounded-full px-1.5 text-[10px] font-bold leading-4', d === selected ? 'bg-brand-accent text-white' : 'bg-brand-accent/15 text-brand-accent')}>{marks[d]}</span> : null}
          </button>))}
      </div>
    </div>
  )
}
