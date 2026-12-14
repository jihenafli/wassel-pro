'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { FileText, Phone, Trash2 } from 'lucide-react'
import { FAILURE_REASONS, STATUS_TRANSITIONS, SHIPMENT_STATUS_LABELS, type ShipmentStatus } from '@wassel/shared'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/field'
import { Pill, Skeleton, StatusBadge, ErrorNote } from '@/components/ui/misc'
import { del, get, openPdf, post } from '@/lib/api'
import { dateTime, money, statusLabel } from '@/lib/format'
import { useSession } from '@/lib/session'
import { cn } from '@/lib/cn'

const RISK: Record<string, { label: string; tone: 'emerald' | 'amber' | 'rose' | 'slate' }> = { LOW: { label: 'Risque faible', tone: 'emerald' }, MEDIUM: { label: 'Risque moyen', tone: 'amber' }, HIGH: { label: 'Risque élevé', tone: 'rose' }, INSUFFICIENT: { label: 'Données insuffisantes', tone: 'slate' } }

export function ShipmentDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can } = useSession(); const qc = useQueryClient()
  const [reason, setReason] = useState(''); const [driver, setDriver] = useState('')
  const q = useQuery<any>({ queryKey: ['shipment', id], queryFn: () => get(`/shipments/${id}`), enabled: !!id })
  const drivers = useQuery<any[]>({ queryKey: ['drivers'], queryFn: () => get('/drivers'), enabled: !!id && can('shipments.assign') })
  const risk = useQuery<any>({ queryKey: ['risk', id], queryFn: () => get(`/ai/risk-score/${id}`), enabled: !!id && can('shipments.assign') && !!q.data && !['DELIVERED', 'CANCELLED', 'RETURNED'].includes(q.data.status) })
  const refresh = () => { qc.invalidateQueries({ queryKey: ['shipment', id] }); qc.invalidateQueries({ queryKey: ['shipments'] }); qc.invalidateQueries({ queryKey: ['risk', id] }) }
  const status = useMutation({ mutationFn: (b: any) => post(`/shipments/${id}/status`, { ...b, idempotencyKey: crypto.randomUUID() }), onSuccess: () => { toast.success('Statut mis à jour'); setReason(''); refresh() }, onError: (e) => toast.error((e as Error).message) })
  const assign = useMutation({ mutationFn: () => post(`/shipments/${id}/assign`, { driverId: driver }), onSuccess: () => { toast.success('Livreur affecté'); setDriver(''); refresh() }, onError: (e) => toast.error((e as Error).message) })
  const remove = useMutation({ mutationFn: () => del(`/shipments/${id}`), onSuccess: () => { toast.success('Colis envoyé à la corbeille'); refresh(); onClose() }, onError: (e) => toast.error((e as Error).message) })

  const s = q.data
  const next: ShipmentStatus[] = s ? (STATUS_TRANSITIONS[s.status as ShipmentStatus] as ShipmentStatus[]) : []

  return (
    <Dialog open={!!id} onClose={onClose} side title={s?.trackingNumber ?? 'Colis'} description={s ? `Créé le ${dateTime(s.createdAt)}` : undefined}
      footer={s && <>
        <Button variant="secondary" onClick={() => openPdf(`/labels/shipments/${id}.pdf`)}><FileText className="h-4 w-4" />Étiquette PDF</Button>
        {can('shipments.delete') && <Button variant="ghost" onClick={() => confirm('Envoyer ce colis à la corbeille ?') && remove.mutate()}><Trash2 className="h-4 w-4" />Supprimer</Button>}</>}>
      {q.isLoading && <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>}
      {q.error && <ErrorNote message={(q.error as Error).message} />}
      {s && <div className="space-y-7">
        <div className="flex flex-wrap items-center gap-2"><StatusBadge status={s.status} className="text-sm" />{risk.data && <span title={risk.data.reasons?.join(' · ')}><Pill tone={RISK[risk.data.level]?.tone}>{RISK[risk.data.level]?.label}</Pill></span>}</div>
        {risk.data && <div className="rounded-xl bg-paper p-4 text-sm"><p className="font-semibold">Pourquoi ce score ?</p>
          {risk.data.message && <p className="mt-1 text-mute">{risk.data.message}</p>}
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-mute">{risk.data.reasons.length ? risk.data.reasons.map((r: string) => <li key={r}>{r}</li>) : <li>Aucun facteur de risque détecté.</li>}</ul></div>}

        <section><h3 className="text-sm font-bold">Destinataire</h3>
          <p className="mt-2 font-semibold">{s.recipientName}</p>
          <a href={`tel:${s.recipientPhone}`} className="mt-1 inline-flex items-center gap-2 text-sm font-semibold text-brand-accent"><Phone className="h-4 w-4" />{s.recipientPhone}</a>
          {s.recipientPhone2 && <p className="text-sm text-mute">2ᵉ numéro : {s.recipientPhone2}</p>}
          <p className="mt-2 text-sm text-mute">{s.address}<br />{[s.delegation, s.governorate].filter(Boolean).join(', ')}</p>
          {s.instructions && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{s.instructions}</p>}</section>

        <section className="rounded-xl border border-line p-4"><h3 className="text-sm font-bold">Montants</h3>
          <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm"><dt className="text-mute">COD</dt><dd className="text-right font-semibold">{money(s.codAmount)}</dd>
            <dt className="text-mute">Frais ({s.feePayer === 'SENDER' ? 'expéditeur' : 'destinataire'})</dt><dd className="text-right font-semibold">{money(s.deliveryFee)}</dd>
            <dt className="font-semibold">À encaisser</dt><dd className="text-right text-base font-extrabold">{money(s.cod.amountCollected)}</dd>
            <dt className="text-mute">Net boutique</dt><dd className="text-right font-semibold">{money(s.cod.netDueClient)}</dd></dl></section>

        {can('shipments.assign') && <section className="text-sm"><h3 className="text-sm font-bold">Affectation</h3>
          <p className="mt-2 text-mute">Boutique : <b className="text-ink">{s.clientName ?? '—'}</b> · Livreur : <b className="text-ink">{s.driverName ?? 'non affecté'}</b></p>
          {can('shipments.assign') && !['DELIVERED', 'CANCELLED', 'RETURNED'].includes(s.status) && <div className="mt-3 flex gap-2">
            <Select value={driver} onChange={(e) => setDriver(e.target.value)} aria-label="Livreur"><option value="">Choisir un livreur…</option>{drivers.data?.map((d) => <option key={d.id} value={d.id}>{d.firstName} {d.lastName}</option>)}</Select>
            <Button variant="secondary" disabled={!driver} loading={assign.isPending} onClick={() => assign.mutate()}>{s.driverName ? 'Réaffecter' : 'Affecter'}</Button></div>}</section>}

        {can('shipments.update') && next.length > 0 && <section><h3 className="text-sm font-bold">Changer le statut</h3>
          <div className="mt-3 flex flex-wrap gap-2">{next.map((n) => <Button key={n} size="sm" variant={n === 'CANCELLED' || n === 'DELIVERY_FAILED' ? 'secondary' : 'primary'} disabled={status.isPending || (n === 'DELIVERY_FAILED' && !reason)} onClick={() => status.mutate({ newStatus: n, reason: n === 'DELIVERY_FAILED' ? reason : undefined })}>{SHIPMENT_STATUS_LABELS[n]}</Button>)}</div>
          {next.includes('DELIVERY_FAILED') && <div className="mt-3"><Select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Motif d’échec"><option value="">Motif (requis pour « Échec de livraison »)</option>{FAILURE_REASONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</Select></div>}</section>}

        <section><h3 className="text-sm font-bold">Historique</h3>
          <ol className="mt-3">{[...s.events].reverse().map((e: any, i: number, a: any[]) => (
            <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">{i < a.length - 1 && <span className="absolute left-[6px] top-4 h-full w-px bg-line" />}
              <span className={cn('relative mt-1.5 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-white ring-1', i === 0 ? 'bg-brand-accent ring-brand-accent' : 'bg-line ring-line')} />
              <div className="text-sm"><p className="font-semibold">{statusLabel(e.newStatus)}{e.reason && <span className="font-normal text-mute"> — {FAILURE_REASONS.find((r) => r.key === e.reason)?.label ?? e.reason}</span>}</p><p className="text-xs text-mute">{dateTime(e.createdAt)}{e.userName?.trim() && ` · ${e.userName}`}</p>{e.comment && <p className="mt-0.5 rounded-md bg-paper px-2 py-1 text-xs text-ink">{e.comment}</p>}{e.lat != null && <a href={`https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lng}#map=17/${e.lat}/${e.lng}`} target="_blank" rel="noreferrer" className="text-xs font-semibold text-brand-accent">Voir le lieu sur la carte</a>}</div></li>))}</ol></section>
      </div>}
    </Dialog>
  )
}
