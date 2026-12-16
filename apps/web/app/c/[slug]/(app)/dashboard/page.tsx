'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight } from 'lucide-react'
import { ErrorNote, PageHeader, Skeleton, Tabs } from '@/components/ui/misc'
import { Kpi } from '@/components/data'
import { get } from '@/lib/api'
import { money, shortDay } from '@/lib/format'
import { useSession } from '@/lib/session'
import { Field, Input } from '@/components/ui/field'
import Link from 'next/link'
import { ShopDashboard } from '@/components/shop-dashboard'
import { AlertCard } from '@/components/alerts'
import type { AlertItem } from '@wassel/shared'

type Range = 'today' | 'week' | 'month' | 'custom'
interface Stats {
  kpi: { total: number; created: number; outForDelivery: number; delivered: number; failed: number; returned: number; deliveryRate: number | null }
  cod: { toCollect: number; withDrivers: number; payableToClients: number }
  perDay: { day: string; created: number; delivered: number }[]
  drivers: { id: string; name: string; delivered: number; failed: number }[]
}

export default function DashboardPage() {
  const { user, can } = useSession()
  if (!can('dashboard.read')) return <ShopDashboard />
  return <StaffDashboard />
}

function StaffDashboard() {
  const { user } = useSession()
  const alerts = useQuery<{ alerts: AlertItem[] }>({ queryKey: ['alerts', false], queryFn: () => get('/alerts'), refetchInterval: 60_000 })
  const top = (alerts.data?.alerts ?? []).slice(0, 3)
  const [range, setRange] = useState<Range>('week')
  const [from, setFrom] = useState(''); const [to, setTo] = useState('')
  const qs = range === 'custom' ? `range=custom&from=${from}&to=${to}` : `range=${range}`
  const q = useQuery<Stats>({ queryKey: ['stats', qs], queryFn: () => get(`/dashboard/stats?${qs}`), enabled: range !== 'custom' || (!!from && !!to) })
  const k = q.data?.kpi

  return (
    <>
      <PageHeader title={`Bonjour ${user.firstName ?? ''}`.trim()} description="L’état réel de vos colis et de l’argent encaissé à la livraison."
        actions={<Tabs value={range} onChange={setRange} items={[{ key: 'today', label: 'Aujourd’hui' }, { key: 'week', label: '7 jours' }, { key: 'month', label: '30 jours' }, { key: 'custom', label: 'Période' }]} />} />
      {top.length > 0 && <section className="mb-5" aria-label="Alertes à traiter"><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold">Alertes à traiter ({alerts.data!.alerts.length})</h2><Link href={`/c/${user.companySlug}/alerts`} className="text-sm font-semibold text-brand-accent">Tout voir</Link></div><div className="space-y-2">{top.map((a) => <AlertCard key={a.key} a={a} base={`/c/${user.companySlug}`} />)}</div></section>}
      {range === 'custom' && <div className="mb-5 flex max-w-md gap-3"><Field label="Du" className="flex-1">{(p) => <Input {...p} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field><Field label="Au" className="flex-1">{(p) => <Input {...p} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}</Field></div>}
      {q.error && <ErrorNote message={(q.error as Error).message} onRetry={() => q.refetch()} />}

      {/* Ligne de colis : du dépôt jusqu'à la porte */}
      <section className="sheet mb-5 p-6" aria-label="Pipeline des colis">
        <div className="grid gap-5 sm:grid-cols-5">
          {[['Nouveaux', k?.created], ['En livraison', k?.outForDelivery], ['Livrés', k?.delivered], ['Échoués', k?.failed], ['Retournés', k?.returned]].map(([label, v], i) => (
            <div key={label as string} className="relative">
              <p className="text-xs font-semibold text-mute">{label}</p>
              {q.isLoading ? <Skeleton className="mt-2 h-9 w-16" /> : <p className="mt-1 font-display text-4xl font-extrabold">{v as number}</p>}
              {i < 4 && <ArrowRight className="absolute -right-3 top-8 hidden h-4 w-4 text-line sm:block" />}
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-line pt-4 text-sm">
          <span><span className="text-mute">Total sur la période </span><b>{k?.total ?? '—'}</b></span>
          <span><span className="text-mute">Taux de livraison </span><b className="text-brand-accent">{k?.deliveryRate != null ? `${k.deliveryRate} %` : 'pas encore de colis clôturé'}</b></span>
        </div>
      </section>

      {/* Piste de l'argent : où est chaque dinar */}
      <section className="mb-5 grid gap-4 md:grid-cols-3" aria-label="Piste du COD">
        <Kpi label="COD à encaisser" value={q.data ? money(q.data.cod.toCollect) : '—'} hint="colis actuellement en livraison" />
        <Kpi label="COD en caisse livreurs" value={q.data ? money(q.data.cod.withDrivers) : '—'} hint="encaissé, pas encore remis à la société" tone="warn" />
        <Kpi label="COD à reverser aux boutiques" value={q.data ? money(q.data.cod.payableToClients) : '—'} hint="net dû après remise de caisse" tone="accent" />
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className="sheet p-6">
          <h2 className="text-lg font-bold">Volume par jour</h2>
          <div className="mt-4 h-64" role="img" aria-label="Histogramme des colis créés et livrés par jour">
            {q.data && <ResponsiveContainer width="100%" height="100%"><BarChart data={q.data.perDay} margin={{ left: -18, right: 4 }}>
              <CartesianGrid vertical={false} stroke="rgb(223 229 238)" /><XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} fontSize={12} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
              <Tooltip labelFormatter={(l) => shortDay(String(l))} cursor={{ fill: 'rgb(243 246 250)' }} contentStyle={{ borderRadius: 12, border: '1px solid rgb(223 229 238)' }} />
              <Bar dataKey="created" name="Créés" fill="rgb(var(--brand-primary-rgb))" radius={[5, 5, 0, 0]} /><Bar dataKey="delivered" name="Livrés" fill="rgb(var(--brand-secondary-rgb))" radius={[5, 5, 0, 0]} />
            </BarChart></ResponsiveContainer>}
          </div>
        </section>
        <section className="sheet p-6">
          <h2 className="text-lg font-bold">Performance des livreurs</h2>
          {q.data && q.data.drivers.length === 0 && <p className="mt-4 text-sm text-mute">Aucun livreur pour le moment.</p>}
          <ul className="mt-4 space-y-4">
            {q.data?.drivers.map((d) => {
              const total = d.delivered + d.failed
              return <li key={d.id}><div className="flex justify-between text-sm"><span className="font-semibold">{d.name}</span><span className="text-mute">{d.delivered} livrés · {d.failed} échecs</span></div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-paper"><div className="h-full rounded-full bg-brand-accent" style={{ width: total ? `${(d.delivered / total) * 100}%` : '0%' }} /></div></li>
            })}
          </ul>
        </section>
      </div>
    </>
  )
}
