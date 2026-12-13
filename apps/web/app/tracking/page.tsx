'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { PackageSearch } from 'lucide-react'
import { SHIPMENT_STATUSES } from '@wassel/shared'
import { Logo, StatusBadge, Skeleton, ErrorNote } from '@/components/ui/misc'
import { TrackingBox } from '@/components/tracking-box'
import { get, ApiError } from '@/lib/api'
import { dateTime, statusLabel } from '@/lib/format'
import { cn } from '@/lib/cn'
import { FAILURE_REASONS } from '@wassel/shared'

interface Tracking { trackingNumber: string; status: string; governorate: string; createdAt: string; updatedAt: string; company: { name: string }; events: { status: string; reason: string | null; at: string }[] }
const reasonLabel = (k?: string | null) => FAILURE_REASONS.find((r) => r.key === k)?.label ?? k
const PROGRESS = ['CREATED', 'PICKED_UP', 'AT_WAREHOUSE', 'OUT_FOR_DELIVERY', 'DELIVERED']

function Result() {
  const t = useSearchParams().get('t')?.trim() ?? ''
  const q = useQuery<Tracking, ApiError>({ queryKey: ['tracking', t], queryFn: () => get(`/tracking?trackingNumber=${encodeURIComponent(t)}`), enabled: !!t, retry: false })

  if (!t) return <p className="mt-10 text-center text-mute">Saisissez un numéro de suivi pour afficher l’historique de votre colis.</p>
  if (q.isLoading) return <div className="mt-10 space-y-3"><Skeleton className="h-28" /><Skeleton className="h-64" /></div>
  if (q.error) {
    const notFound = q.error.status === 404
    return <div className="mt-10"><div className="sheet flex flex-col items-center px-6 py-12 text-center"><PackageSearch className="h-9 w-9 text-mute" /><h2 className="mt-3 text-lg font-bold">{notFound ? 'Aucun colis trouvé' : 'Recherche impossible'}</h2><p className="mt-1 max-w-sm text-sm text-mute">{notFound ? 'Vérifiez le numéro (lettres et chiffres, sans espace) ou contactez l’expéditeur.' : q.error.message}</p></div></div>
  }
  const s = q.data!
  const reached = PROGRESS.indexOf(s.status)
  const off = reached === -1
  return (
    <div className="mt-10 animate-rise space-y-5">
      <div className="sheet p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-xs font-semibold text-mute">Numéro de suivi</p><p className="mt-1 font-display text-2xl font-extrabold tracking-wide">{s.trackingNumber}</p><p className="mt-1 text-sm text-mute">Destination : {s.governorate} · {s.company.name}</p></div>
          <StatusBadge status={s.status} className="text-sm" />
        </div>
        <ol className="mt-7 grid grid-cols-5 gap-1.5" aria-label="Progression">
          {PROGRESS.map((p, i) => <li key={p} className="min-w-0"><div className={cn('h-1.5 rounded-full', !off && i <= reached ? 'bg-brand-accent' : 'bg-line')} /><p className={cn('mt-2 truncate text-[11px] font-semibold sm:text-xs', !off && i <= reached ? 'text-ink' : 'text-mute')}>{statusLabel(p)}</p></li>)}
        </ol>
      </div>
      <div className="sheet p-6">
        <h2 className="text-lg font-bold">Historique</h2>
        <ol className="mt-5 space-y-0">
          {[...s.events].reverse().map((e, i, a) => (
            <li key={i} className="relative flex gap-4 pb-6 last:pb-0">
              {i < a.length - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-line" aria-hidden />}
              <span className={cn('relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-[3px] border-white ring-1', i === 0 ? 'bg-brand-accent ring-brand-accent' : 'bg-line ring-line')} />
              <div><p className="font-semibold">{statusLabel(e.status)}{e.reason && <span className="font-normal text-mute"> — {reasonLabel(e.reason)}</span>}</p><p className="text-sm text-mute">{dateTime(e.at)}</p></div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

function SearchBox() {
  const t = useSearchParams().get('t') ?? ''
  return <TrackingBox key={t} defaultValue={t} />
}

export default function TrackingPage() {
  return (
    <div className="min-h-screen bg-paper">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5"><Link href="/"><Logo /></Link><Link href="/login" className="text-sm font-semibold text-mute hover:text-ink">Connexion</Link></header>
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-6">
        <h1 className="text-[34px] font-extrabold">Suivre un colis</h1>
        <div className="mt-5"><Suspense><SearchBox /></Suspense></div>
        <Suspense><Result /></Suspense>
        <p className="mt-10 text-xs text-mute">Par confidentialité, cette page n’affiche ni montant, ni identité du livreur, ni information sur l’expéditeur.</p>
      </main>
    </div>
  )
}
