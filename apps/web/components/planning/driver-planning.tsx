'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, X } from 'lucide-react'
import { Calendar, longDate, monthKey, todayTunis } from '@/components/calendar'
import { AddToPlanDialog } from '@/components/planning/add-dialog'
import { StatusBadge } from '@/components/ui/misc'
import { del, get } from '@/lib/api'

/** Planning du livreur : calendrier, puis panneau coloré « Colis planifiés » avec le bouton « + ». */
export function DriverPlanning() {
  const qc = useQueryClient(); const today = todayTunis()
  const [date, setDate] = useState(today); const [month, setMonth] = useState(monthKey(today)); const [adding, setAdding] = useState(false)
  const cal = useQuery<{ day: string; count: number }[]>({ queryKey: ['plan-calendar', month], queryFn: () => get(`/planning/calendar?month=${month}`) })
  const day = useQuery<any[]>({ queryKey: ['plan-day', date], queryFn: () => get(`/planning/day?date=${date}`) })
  const remove = useMutation({ mutationFn: (id: string) => del(`/planning/${id}`), onSuccess: () => { toast.success('Retiré du planning'); qc.invalidateQueries({ predicate: (x) => String(x.queryKey[0]).startsWith('plan') }) }, onError: (e) => toast.error((e as Error).message) })
  const marks = Object.fromEntries((cal.data ?? []).map((c) => [c.day, Number(c.count)]))
  const past = date < today

  return (
    <div>
      <section className="px-5 pb-6 pt-5"><Calendar month={month} selected={date} marks={marks} onSelect={setDate} onMonth={setMonth} /></section>
      <section className="min-h-[320px] rounded-t-[32px] bg-brand px-5 pb-10 pt-6 text-white">
        <div className="flex items-start justify-between gap-3">
          <div><h2 className="font-display text-xl font-extrabold">Colis planifiés</h2><p className="text-sm capitalize text-white/70">{longDate(date)}{date === today && ' · aujourd’hui'}</p></div>
          <button onClick={() => setAdding(true)} disabled={past} aria-label="Ajouter des colis au planning" className="grid h-11 w-11 place-items-center rounded-xl bg-white text-brand shadow-sm transition active:scale-95 disabled:opacity-40"><Plus className="h-6 w-6" /></button>
        </div>
        {past && <p className="mt-3 text-sm text-white/70">Jour passé : le planning est en lecture seule.</p>}
        <ul className="mt-5 space-y-2.5">
          {day.data?.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold">{p.position}</span>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{p.recipientName}</p><p className="truncate text-xs text-white/65">{p.trackingNumber} · {[p.delegation, p.governorate].filter(Boolean).join(', ')}</p></div>
              <StatusBadge status={p.status} />
              {!past && !['DELIVERED', 'CANCELLED', 'RETURNED'].includes(p.status) && <button onClick={() => remove.mutate(p.id)} aria-label={`Retirer ${p.recipientName}`} className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>}
            </li>))}
        </ul>
        {day.data?.length === 0 && <p className="mt-8 text-center text-sm text-white/65">Rien de planifié ce jour.<br />Touchez « + » pour ajouter vos colis.</p>}
      </section>
      <AddToPlanDialog open={adding} onClose={() => setAdding(false)} date={date} />
    </div>
  )
}
