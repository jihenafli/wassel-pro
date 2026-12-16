'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { useQuery } from '@tanstack/react-query'
import { Navigation, Phone } from 'lucide-react'
import { PageHeader, Pill, Skeleton } from '@/components/ui/misc'
import { Input } from '@/components/ui/field'
import { todayTunis } from '@/components/calendar'
import { get } from '@/lib/api'
import { cn } from '@/lib/cn'

const FleetMap = dynamic(() => import('@/components/fleet-map'), { ssr: false, loading: () => <Skeleton className="h-full min-h-[420px]" /> })

function ago(iso: string | null) {
  if (!iso) return null
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  return min < 1 ? 'à l’instant' : min < 60 ? `il y a ${min} min` : min < 1440 ? `il y a ${Math.round(min / 60)} h` : `il y a ${Math.round(min / 1440)} j`
}

/** Suivi de la flotte : dernière position GPS de chaque livreur et parcours d'une journée (positions + lieux des livraisons). */
export default function FleetPage() {
  const [selected, setSelected] = useState<string | null>(null); const [date, setDate] = useState(todayTunis())
  const q = useQuery<any[]>({ queryKey: ['fleet'], queryFn: () => get('/fleet/drivers'), refetchInterval: 30_000 })
  const trail = useQuery<any>({ queryKey: ['trail', selected, date], queryFn: () => get(`/fleet/drivers/${selected}/trail?date=${date}`), enabled: !!selected })
  const rows = q.data ?? []
  const online = (d: any) => d.shiftStarted && d.lastSeen && Date.now() - new Date(d.lastSeen).getTime() < 5 * 60_000

  return (
    <>
      <PageHeader title="Suivi des livreurs" description="Le GPS d’un livreur n’est actif que pendant son service (bouton « En service » dans son application). Mise à jour automatique toutes les 30 secondes." />
      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <div className="space-y-3">
          <div className="sheet p-4"><label className="text-xs font-semibold text-mute" htmlFor="trail-date">Parcours du jour</label><Input id="trail-date" type="date" value={date} max={todayTunis()} onChange={(e) => setDate(e.target.value)} className="mt-1.5" /></div>
          {q.isLoading && [1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
          {rows.map((d) => (
            <button key={d.id} onClick={() => setSelected(d.id === selected ? null : d.id)} aria-pressed={d.id === selected}
              className={cn('sheet block w-full p-4 text-left transition hover:border-brand-accent', d.id === selected && 'border-brand-accent ring-2 ring-brand-accent/25')}>
              <div className="flex items-start justify-between gap-2"><p className="font-bold">{d.firstName} {d.lastName}</p>{d.shiftStarted ? (online(d) ? <Pill tone="emerald">En service</Pill> : <Pill tone="amber">En service · GPS silencieux</Pill>) : <Pill>Hors service</Pill>}</div>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-mute"><Navigation className="h-3.5 w-3.5" />{d.shiftStarted ? (d.lastSeen ? `Position ${ago(d.lastSeen)}` : 'En attente de position') : d.lastSeen ? `Dernière position ${ago(d.lastSeen)} (suivi arrêté)` : 'Aucune position reçue'}</p>
              <dl className="mt-3 grid grid-cols-4 gap-1 text-center text-xs"><div><dt className="text-mute">Planifiés</dt><dd className="text-base font-extrabold">{d.plannedToday}</dd></div><div><dt className="text-mute">À livrer</dt><dd className="text-base font-extrabold">{d.activeShipments}</dd></div><div><dt className="text-mute">Livrés</dt><dd className="text-base font-extrabold text-emerald-600">{d.deliveredToday}</dd></div><div><dt className="text-mute">Échecs</dt><dd className="text-base font-extrabold text-rose-600">{d.failedToday}</dd></div></dl>
              <a href={`tel:${d.phone}`} onClick={(e) => e.stopPropagation()} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-accent"><Phone className="h-3.5 w-3.5" />{d.phone}</a>
            </button>))}
          {!q.isLoading && rows.length === 0 && <p className="sheet p-5 text-sm text-mute">Aucun livreur actif.</p>}
        </div>
        <div className="sheet min-h-[480px] overflow-hidden p-1.5">
          <FleetMap drivers={rows} selected={selected} trail={trail.data} onSelect={setSelected} />
          {selected && trail.data && trail.data.points.length === 0 && trail.data.stops.length === 0 && <p className="px-4 py-3 text-sm text-mute">Aucune position enregistrée pour ce livreur ce jour-là.</p>}
        </div>
      </div>
    </>
  )
}
