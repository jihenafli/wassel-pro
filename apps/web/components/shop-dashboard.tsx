'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, PackageSearch, Search, Undo2, WalletCards } from 'lucide-react'
import { FAILURE_REASONS } from '@wassel/shared'
import { Button } from '@/components/ui/button'
import { Skeleton, StatusBadge } from '@/components/ui/misc'
import { Kpi } from '@/components/data'
import { ShipmentDrawer } from '@/components/shipments/shipment-drawer'
import { get } from '@/lib/api'
import { dateTime, money } from '@/lib/format'
import { useSession } from '@/lib/session'

/** Tableau de bord d'une boutique : suivre un colis par son code, voir ses retours et son COD. */
export function ShopDashboard() {
  const { user } = useSession(); const base = `/c/${user.companySlug}`
  const [code, setCode] = useState(''); const [openId, setOpenId] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const d = useQuery<any>({ queryKey: ['shop-dashboard'], queryFn: () => get('/dashboard/shop') })
  const cod = useQuery<any>({ queryKey: ['my-cod'], queryFn: () => get('/finance/my-cod') })

  async function track(e: React.FormEvent) {
    e.preventDefault(); const c = code.trim(); if (!c) return
    setBusy(true); setMsg('')
    try {
      const r = await get<any>(`/shipments?search=${encodeURIComponent(c)}&pageSize=5`)
      const hit = r.data.find((s: any) => s.trackingNumber.toLowerCase() === c.toLowerCase()) ?? r.data[0]
      if (hit) setOpenId(hit.id); else setMsg('Aucun colis avec ce code dans votre compte. Vérifiez le code (lettres et chiffres, ex. WSL-000123-AB7K2P).')
    } catch (err) { setMsg((err as Error).message) } finally { setBusy(false) }
  }
  const k = d.data?.kpi
  const tiles = [['En cours', k?.inProgress, 'progress', ''], ['Livrés', k?.delivered, 'delivered', 'accent'], ['Échecs', k?.failed, 'failed', 'danger'], ['Retours', k?.returned, 'closed', 'warn']] as const

  return (
    <>
      <section className="sheet mb-5 overflow-hidden">
        <div className="bg-brand px-5 py-6 text-white sm:px-8 sm:py-8">
          <p className="text-sm text-white/70">{user.companyName}</p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-tight sm:text-[34px]">Bonjour {user.firstName}</h1>
          <p className="mt-2 max-w-xl text-sm text-white/75">Entrez le code d’un colis pour suivre sa livraison, de la prise en charge jusqu’à la remise.</p>
          <form onSubmit={track} role="search" className="mt-5 flex max-w-xl gap-2 rounded-2xl bg-white p-1.5 shadow-sheet">
            <Search className="ml-3 mt-3 h-5 w-5 shrink-0 text-mute" aria-hidden /><label htmlFor="shop-code" className="sr-only">Code du colis</label>
            <input id="shop-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code du colis (WSL-…)" autoComplete="off" autoCapitalize="characters" spellCheck={false} className="h-11 min-w-0 flex-1 bg-transparent px-1 text-base font-semibold tracking-wide text-ink outline-none placeholder:font-normal placeholder:tracking-normal placeholder:text-mute/70" />
            <Button type="submit" variant="accent" loading={busy}>Suivre</Button>
          </form>
          {msg && <p role="alert" className="mt-3 max-w-xl rounded-lg bg-white/12 px-3 py-2 text-sm">{msg}</p>}
        </div>
      </section>

      <section className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Mes colis">
        {tiles.map(([label, v, view, tone]) => <Link key={label} href={`${base}/shipments?view=${view}`} className="block transition hover:-translate-y-0.5"><Kpi label={label} value={d.isLoading ? <Skeleton className="h-8 w-12" /> : v ?? 0} tone={tone || undefined} hint="voir la liste" /></Link>)}
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <section className="sheet p-5 sm:p-6">
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-bold"><Undo2 className="h-5 w-5 text-brand-accent" />Retours et échecs</h2><Link href={`${base}/shipments?view=failed`} className="text-sm font-semibold text-brand-accent">Tout voir</Link></div>
          {d.data?.issues.length === 0 && <p className="mt-5 flex items-center gap-3 text-sm text-mute"><PackageSearch className="h-5 w-5" />Aucun échec ni retour : tout est en bonne voie.</p>}
          <ul className="mt-4 divide-y divide-line">
            {d.data?.issues.map((i: any) => (
              <li key={i.id}><button onClick={() => setOpenId(i.id)} className="flex w-full flex-col gap-1 py-3.5 text-left sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <span className="min-w-0"><b className="block truncate">{i.recipientName}</b><span className="block text-xs font-semibold tracking-wide text-mute">{i.trackingNumber}</span>
                  {i.reason && <span className="mt-1 block text-sm text-rose-700"><b>{FAILURE_REASONS.find((f) => f.key === i.reason)?.label ?? i.reason}</b>{i.note ? ` — ${i.note}` : ''}</span>}</span>
                <span className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end"><StatusBadge status={i.status} /><span className="text-xs text-mute">{dateTime(i.updatedAt)}</span></span></button></li>))}
          </ul>
        </section>

        <section className="sheet p-5 sm:p-6">
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-bold"><WalletCards className="h-5 w-5 text-brand-accent" />Mon COD</h2><Link href={`${base}/finance`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-accent">Détail <ArrowRight className="h-4 w-4" /></Link></div>
          <dl className="mt-4 space-y-3">
            {[['En attente', cod.data?.pending, 'livré, pas encore remis par le livreur'], ['Disponible', cod.data?.available, 'remis à la société, à vous régler'], ['Déjà réglé', cod.data?.paid, 'paiements reçus']].map(([l, v, h]) => (
              <div key={l as string} className="flex items-baseline justify-between gap-3 border-b border-line pb-3 last:border-0"><div><dt className="text-sm font-semibold">{l}</dt><dd className="text-xs text-mute">{h}</dd></div><dd className="whitespace-nowrap font-display text-xl font-extrabold">{cod.data ? money(v as number) : '—'}</dd></div>))}
          </dl>
        </section>
      </div>
      <ShipmentDrawer id={openId} onClose={() => setOpenId(null)} />
    </>
  )
}
