'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Plus } from 'lucide-react'
import { Calendar, longDate, monthKey, todayTunis } from '@/components/calendar'
import { AddToPlanDialog } from '@/components/planning/add-dialog'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/field'
import { EmptyState, ErrorNote, PageHeader, Pill, StatusBadge } from '@/components/ui/misc'
import { get } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { cn } from '@/lib/cn'

/** Planning de tous les livreurs pour la journée choisie, avec l'historique des ajouts/retraits (qui, quand). */
export default function PlanningPage() {
  const today = todayTunis()
  const [date, setDate] = useState(today); const [month, setMonth] = useState(monthKey(today))
  const [driver, setDriver] = useState(''); const [history, setHistory] = useState(false); const [adding, setAdding] = useState(false)
  const drivers = useQuery<any[]>({ queryKey: ['drivers'], queryFn: () => get('/drivers') })
  const cal = useQuery<{ day: string; count: number }[]>({ queryKey: ['plan-calendar', month, driver], queryFn: () => get(`/planning/calendar?month=${month}${driver ? `&driverId=${driver}` : ''}`) })
  const day = useQuery<any[]>({ queryKey: ['plan-day', date, driver, history], queryFn: () => get(`/planning/day?date=${date}${driver ? `&driverId=${driver}` : ''}${history ? '&history=1' : ''}`) })
  const marks = Object.fromEntries((cal.data ?? []).map((c) => [c.day, Number(c.count)]))
  const byDriver = useMemo(() => {
    const m = new Map<string, any[]>()
    for (const p of day.data ?? []) m.set(p.driverId, [...(m.get(p.driverId) ?? []), p])
    return m
  }, [day.data])
  const list = (drivers.data ?? []).filter((d) => !driver || d.id === driver)

  return (
    <>
      <PageHeader title="Planning des livreurs" description="La journée de chaque livreur, telle qu’il l’a planifiée. Chaque ajout et chaque retrait est tracé."
        actions={<><Select value={driver} onChange={(e) => setDriver(e.target.value)} aria-label="Livreur" className="w-52"><option value="">Tous les livreurs</option>{drivers.data?.map((d) => <option key={d.id} value={d.id}>{d.firstName} {d.lastName}</option>)}</Select>
          <Button disabled={!driver || date < today} onClick={() => setAdding(true)} title={!driver ? 'Choisissez un livreur' : undefined}><Plus className="h-4 w-4" />Planifier pour lui</Button></>} />
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="sheet h-fit p-5"><Calendar month={month} selected={date} marks={marks} onSelect={setDate} onMonth={setMonth} />
          <label className="mt-5 flex items-center gap-2 border-t border-line pt-4 text-sm font-semibold"><input type="checkbox" checked={history} onChange={(e) => setHistory(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--brand-secondary-rgb))]" />Afficher l’historique des modifications</label></div>
        <div className="space-y-4">
          <h2 className="text-lg font-bold capitalize">{longDate(date)}{date === today && <span className="ml-2 align-middle"><Pill tone="emerald">Aujourd’hui</Pill></span>}</h2>
          {day.error && <ErrorNote message={(day.error as Error).message} />}
          {list.length === 0 && <div className="sheet"><EmptyState icon={CalendarDays} title="Aucun livreur" text="Ajoutez des livreurs pour suivre leur planning." /></div>}
          {list.map((d) => {
            const items = byDriver.get(d.id) ?? []; const active = items.filter((i) => !i.removedAt)
            return (
              <section key={d.id} className="sheet overflow-hidden">
                <header className="flex items-center justify-between border-b border-line px-5 py-3.5"><h3 className="font-bold">{d.firstName} {d.lastName}</h3><Pill tone={active.length ? 'sky' : 'slate'}>{active.length ? `${active.length} colis planifié${active.length > 1 ? 's' : ''}` : 'Pas de planning'}</Pill></header>
                {items.length > 0 && <ul className="divide-y divide-line">{items.map((p) => (
                  <li key={p.id} className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm', p.removedAt && 'bg-paper/70 text-mute')}>
                    <span className={cn('grid h-6 w-6 place-items-center rounded-full bg-paper text-xs font-bold', p.removedAt && 'line-through')}>{p.position}</span>
                    <div className="min-w-0 flex-1"><p className={cn('font-semibold', p.removedAt && 'line-through')}>{p.recipientName} <span className="font-normal text-mute">· {p.trackingNumber}</span></p><p className="text-xs text-mute">{[p.delegation, p.governorate].filter(Boolean).join(', ')}</p></div>
                    {p.removedAt ? <Pill tone="rose">Retiré</Pill> : <StatusBadge status={p.status} />}
                    <p className="basis-full text-xs text-mute sm:basis-auto sm:text-right">Ajouté par {p.addedByName?.trim()} · {dateTime(p.addedAt)}{p.removedAt && <><br />Retiré par {p.removedByName?.trim()} · {dateTime(p.removedAt)}</>}</p>
                  </li>))}</ul>}
              </section>)
          })}
        </div>
      </div>
      {driver && <AddToPlanDialog open={adding} onClose={() => setAdding(false)} date={date} driverId={driver} />}
    </>
  )
}
