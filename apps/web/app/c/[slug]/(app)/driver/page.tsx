'use client'

import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Banknote, CheckCircle2, LogOut, MapPin, PackageCheck, Phone, QrCode, RefreshCw, Truck, XCircle } from 'lucide-react'
import { FAILURE_REASONS } from '@wassel/shared'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/field'
import { EmptyState, ErrorNote, Skeleton, StatusBadge } from '@/components/ui/misc'
import { get, post } from '@/lib/api'
import { money } from '@/lib/format'
import { useSession } from '@/lib/session'

const ACTIVE = 'CREATED,PICKED_UP,AT_WAREHOUSE,OUT_FOR_DELIVERY,DELIVERY_FAILED'

/** Application mobile du livreur : tournée, appel, itinéraire, livraison avec COD, échec avec motif, scan QR. */
export default function DriverPage() {
  const { user, logout } = useSession(); const qc = useQueryClient()
  const [fail, setFail] = useState<any>(null); const [reason, setReason] = useState(''); const [deliver, setDeliver] = useState<any>(null)
  const [scan, setScan] = useState(false); const [filter, setFilter] = useState('')
  // Une clé d'idempotence par action et par colis : un rejeu après coupure réseau ne crée jamais de doublon.
  const keys = useRef<Record<string, string>>({})

  useEffect(() => { if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined) }, [])
  const list = useQuery<any>({ queryKey: ['driver-list'], queryFn: () => get(`/shipments?status=${ACTIVE}&pageSize=100`), refetchInterval: 60_000 })
  const sum = useQuery<any>({ queryKey: ['driver-summary'], queryFn: () => get('/drivers/me/summary'), retry: false })
  const act = useMutation({
    mutationFn: ({ s, newStatus, reason }: { s: any; newStatus: string; reason?: string }) => {
      const k = `${s.id}:${newStatus}`; keys.current[k] ??= crypto.randomUUID()
      return post(`/shipments/${s.id}/status`, { newStatus, reason, idempotencyKey: keys.current[k] }).then((r) => { delete keys.current[k]; return r })
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['driver-list'] }); qc.invalidateQueries({ queryKey: ['driver-summary'] }); setFail(null); setDeliver(null); setReason(''); toast.success('Enregistré') },
    onError: (e) => toast.error(`${(e as Error).message} — vous pouvez réessayer sans risque de doublon.`),
  })

  const rows: any[] = (list.data?.data ?? []).filter((s: any) => !filter || s.trackingNumber.toLowerCase().includes(filter.toLowerCase()))
  const maps = (s: any) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.address}, ${s.delegation ?? ''} ${s.governorate}, Tunisie`)}`

  return (
    <div className="mx-auto min-h-screen max-w-lg pb-24">
      <header className="sticky top-0 z-20 bg-brand px-5 pb-5 pt-5 text-white" style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))' }}>
        <div className="flex items-start justify-between"><div><p className="text-xs text-white/60">{user.companyName}</p><h1 className="font-display text-2xl font-extrabold">Ma tournée</h1></div>
          <div className="flex gap-1"><button onClick={() => { list.refetch(); sum.refetch() }} aria-label="Actualiser" className="rounded-xl p-2.5 hover:bg-white/10"><RefreshCw className={`h-5 w-5 ${list.isFetching ? 'animate-spin' : ''}`} /></button><button onClick={logout} aria-label="Se déconnecter" className="rounded-xl p-2.5 hover:bg-white/10"><LogOut className="h-5 w-5" /></button></div></div>
        {sum.data && <div className="mt-4 grid grid-cols-3 gap-2 text-center">{[['À livrer', sum.data.toDeliver], ['Encaissé', money(sum.data.collected)], ['Reste en caisse', money(sum.data.remaining)]].map(([l, v]) => <div key={l as string} className="rounded-xl bg-white/10 px-2 py-2.5"><p className="text-[11px] text-white/65">{l}</p><p className="text-sm font-extrabold">{v}</p></div>)}</div>}
      </header>

      <main className="space-y-3 px-4 pt-4">
        <div className="flex gap-2"><Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrer par n° de suivi" aria-label="Filtrer" /><Button variant="secondary" onClick={() => setScan(true)} aria-label="Scanner un QR"><QrCode className="h-5 w-5" /></Button></div>
        {list.isLoading && [1, 2].map((i) => <Skeleton key={i} className="h-44" />)}
        {list.error && <ErrorNote message={(list.error as Error).message} onRetry={() => list.refetch()} />}
        {!list.isLoading && rows.length === 0 && <EmptyState icon={PackageCheck} title="Rien à livrer" text="Les colis qui vous sont affectés apparaîtront ici." />}
        {rows.map((s) => (
          <article key={s.id} className="sheet p-4">
            <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-bold tracking-wide text-mute">{s.trackingNumber}</p><h2 className="text-lg font-bold leading-tight">{s.recipientName}</h2></div><StatusBadge status={s.status} /></div>
            <p className="mt-2 text-sm text-mute">{s.address}<br />{[s.delegation, s.governorate].filter(Boolean).join(', ')}</p>
            {s.instructions && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{s.instructions}</p>}
            <p className="mt-3 flex items-center gap-2 text-sm"><Banknote className="h-4 w-4 text-brand-accent" />À encaisser : <b>{(s.codAmount + (s.feePayer === 'RECIPIENT' ? s.deliveryFee : 0)) > 0 ? money(s.codAmount + (s.feePayer === 'RECIPIENT' ? s.deliveryFee : 0)) : 'rien (déjà payé)'}</b></p>
            <div className="mt-3 grid grid-cols-2 gap-2"><a href={`tel:${s.recipientPhone}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold"><Phone className="h-4 w-4" />Appeler</a><a href={maps(s)} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold"><MapPin className="h-4 w-4" />Itinéraire</a></div>
            <div className="mt-2 grid gap-2">
              {s.status === 'CREATED' && <Button size="lg" loading={act.isPending} onClick={() => act.mutate({ s, newStatus: 'PICKED_UP' })}><PackageCheck className="h-5 w-5" />Confirmer la récupération</Button>}
              {['PICKED_UP', 'AT_WAREHOUSE', 'DELIVERY_FAILED'].includes(s.status) && <Button size="lg" loading={act.isPending} onClick={() => act.mutate({ s, newStatus: 'OUT_FOR_DELIVERY' })}><Truck className="h-5 w-5" />Partir en livraison</Button>}
              {s.status === 'OUT_FOR_DELIVERY' && <div className="grid grid-cols-[1fr_auto] gap-2"><Button size="lg" variant="accent" onClick={() => setDeliver(s)}><CheckCircle2 className="h-5 w-5" />Livré</Button><Button size="lg" variant="secondary" onClick={() => setFail(s)} aria-label="Échec de livraison"><XCircle className="h-5 w-5" />Échec</Button></div>}
            </div>
          </article>
        ))}
        <p className="px-2 pt-2 text-center text-xs text-mute">Photo de preuve : nécessite un stockage de fichiers (S3) à configurer. Les actions échouées peuvent être rejouées sans doublon.</p>
      </main>

      <Dialog open={!!deliver} onClose={() => setDeliver(null)} title="Confirmer la livraison" footer={<><Button variant="secondary" onClick={() => setDeliver(null)}>Annuler</Button><Button variant="accent" loading={act.isPending} onClick={() => act.mutate({ s: deliver, newStatus: 'DELIVERED' })}>J’ai encaissé et remis le colis</Button></>}>
        {deliver && <><p className="text-sm text-mute">{deliver.recipientName} · {deliver.trackingNumber}</p>
          <p className="mt-4 rounded-2xl bg-paper p-5 text-center"><span className="block text-xs font-semibold text-mute">Montant à encaisser</span><span className="font-display text-4xl font-extrabold">{money(deliver.codAmount + (deliver.feePayer === 'RECIPIENT' ? deliver.deliveryFee : 0))}</span></p></>}
      </Dialog>
      <Dialog open={!!fail} onClose={() => setFail(null)} title="Échec de livraison" description="Le colis retournera au dépôt pour une nouvelle tentative." footer={<><Button variant="secondary" onClick={() => setFail(null)}>Annuler</Button><Button variant="danger" disabled={!reason} loading={act.isPending} onClick={() => act.mutate({ s: fail, newStatus: 'DELIVERY_FAILED', reason })}>Enregistrer l’échec</Button></>}>
        <Select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Motif"><option value="">Choisir le motif…</option>{FAILURE_REASONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</Select>
      </Dialog>
      <Scanner open={scan} onClose={() => setScan(false)} onFound={(t) => { setFilter(t); setScan(false) }} />
    </div>
  )
}

function Scanner({ open, onClose, onFound }: { open: boolean; onClose: () => void; onFound: (t: string) => void }) {
  const video = useRef<HTMLVideoElement>(null); const [manual, setManual] = useState(''); const [supported, setSupported] = useState(true)
  useEffect(() => {
    if (!open) return
    const Detector = (window as any).BarcodeDetector
    if (!Detector || !navigator.mediaDevices?.getUserMedia) { setSupported(false); return }
    let stream: MediaStream | undefined; let stop = false
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (video.current) { video.current.srcObject = stream; await video.current.play() }
        const det = new Detector({ formats: ['qr_code'] })
        const tick = async () => {
          if (stop || !video.current) return
          const codes = await det.detect(video.current).catch(() => [])
          const raw = codes[0]?.rawValue as string | undefined
          if (raw) { const m = /[?&]t=([^&]+)/.exec(raw); onFound(decodeURIComponent(m?.[1] ?? raw)); return }
          requestAnimationFrame(tick)
        }
        tick()
      } catch { setSupported(false) }
    })()
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [open, onFound])
  return (
    <Dialog open={open} onClose={onClose} title="Scanner le QR de l’étiquette">
      {supported ? <video ref={video} playsInline muted className="aspect-square w-full rounded-xl bg-ink object-cover" /> : <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Le scan par caméra n’est pas disponible sur cet appareil. Saisissez le numéro de suivi.</p>}
      <div className="mt-4 flex gap-2"><Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="WSL-000123-…" aria-label="Numéro de suivi" /><Button disabled={!manual.trim()} onClick={() => onFound(manual.trim())}>OK</Button></div>
    </Dialog>
  )
}
