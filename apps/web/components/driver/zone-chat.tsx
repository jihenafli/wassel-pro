'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { MapPin, MessageCircle, Navigation, X } from 'lucide-react'
import { matchShipmentsToPlaces, normalizeText } from '@wassel/shared'
import { distanceMeters, reverseGeocode } from '@/lib/geocode'
import type { Position } from '@/components/driver/gps'
import { cn } from '@/lib/cn'

interface Msg { id: number; at: Date; kind: 'info' | 'zone'; text: string; parcels?: { id: string; trackingNumber: string; recipientName: string; address: string }[] }
const MIN_INTERVAL = 90_000, MIN_MOVE = 250, REPEAT_AFTER = 30 * 60_000

/**
 * Bulle de chat du livreur : l'assistant prévient quand le livreur arrive dans une zone où il a des colis
 * (« Vous êtes à Sahloul : 3 colis à livrer ici »). Actif uniquement pendant le service.
 */
export function ZoneChat({ onDuty, position, shipments, onOpenParcel, bottomOffset = 'bottom-24' }: { onDuty: boolean; position: Position | null; shipments: any[]; onOpenParcel: (tracking: string) => void; bottomOffset?: string }) {
  const [open, setOpen] = useState(false); const [unread, setUnread] = useState(0); const [checking, setChecking] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([{ id: 0, at: new Date(), kind: 'info', text: 'Bonjour ! Pendant votre service, je vous préviens quand vous arrivez dans une zone où vous avez des colis à livrer.' }])
  const seq = useRef(1); const lastGeo = useRef<{ lat: number; lng: number; at: number } | null>(null); const lastZone = useRef<Record<string, number>>({})
  const list = useRef(shipments); list.current = shipments

  const push = useCallback((m: Omit<Msg, 'id' | 'at'>) => {
    setMsgs((c) => [...c, { ...m, id: seq.current++, at: new Date() }]); setUnread((u) => u + 1)
    if (m.kind === 'zone') navigator.vibrate?.([120, 60, 120])
  }, [])

  const check = useCallback(async (p: Position, force = false) => {
    const prev = lastGeo.current
    if (!force && prev && (Date.now() - prev.at < MIN_INTERVAL || distanceMeters(prev, p) < MIN_MOVE)) return
    lastGeo.current = { lat: p.lat, lng: p.lng, at: Date.now() }
    const active = list.current.filter((s) => !['DELIVERED', 'CANCELLED', 'RETURNED'].includes(s.status))
    const places = await reverseGeocode(p.lat, p.lng)
    if (!places.length) { if (force) push({ kind: 'info', text: 'Je n’arrive pas à identifier votre zone pour le moment (réseau ou position indisponible).' }); return }
    const m = matchShipmentsToPlaces(places, active)
    if (!m) { if (force) push({ kind: 'info', text: `Vous êtes à ${places[0]}. Aucun colis à livrer dans cette zone.` }); return }
    const key = normalizeText(m.place); const at = lastZone.current[key]
    if (!force && at && Date.now() - at < REPEAT_AFTER) return
    lastZone.current[key] = Date.now()
    const parcels = active.filter((s) => m.shipmentIds.includes(s.id)).map((s) => ({ id: s.id, trackingNumber: s.trackingNumber, recipientName: s.recipientName, address: s.address }))
    push({ kind: 'zone', text: `📍 Vous êtes à ${m.place} : ${parcels.length} colis à livrer ici.`, parcels })
  }, [push])

  useEffect(() => { if (onDuty && position) void check(position) }, [onDuty, position, check])
  useEffect(() => { if (open) setUnread(0) }, [open])

  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={`Messages de l’assistant${unread ? `, ${unread} nouveau${unread > 1 ? 'x' : ''}` : ''}`}
        className={cn('fixed right-4 z-30 grid h-14 w-14 place-items-center rounded-full bg-brand-accent text-white shadow-pop transition active:scale-95', bottomOffset, !onDuty && 'bg-slate-400')}>
        <MessageCircle className="h-6 w-6" />
        {unread > 0 && <span className="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full bg-rose-500 px-1 text-xs font-bold">{unread}</span>}
      </button>
      {open && <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Assistant Wassel">
        <div className="absolute inset-0 bg-ink/45" onClick={() => setOpen(false)} />
        <div className="relative flex max-h-[78vh] w-full max-w-md animate-rise flex-col overflow-hidden rounded-t-3xl bg-white shadow-pop sm:rounded-3xl">
          <header className="flex items-center gap-3 bg-brand px-5 py-4 text-white">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-white/15"><MessageCircle className="h-5 w-5" /></span>
            <div className="flex-1"><p className="font-bold leading-tight">Assistant Wassel</p><p className="text-xs text-white/70">{onDuty ? 'Alertes de zone actives' : 'Hors service : alertes désactivées'}</p></div>
            <button onClick={() => setOpen(false)} aria-label="Fermer" className="rounded-lg p-2 hover:bg-white/10"><X className="h-5 w-5" /></button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-paper px-4 py-4" aria-live="polite">
            {msgs.map((m) => (
              <div key={m.id} className="max-w-[92%] rounded-2xl rounded-tl-md bg-white px-4 py-3 text-sm shadow-sheet">
                <p className="font-semibold leading-5">{m.text}</p>
                {m.parcels && <ul className="mt-2 space-y-1.5">{m.parcels.map((p) => <li key={p.id}><button onClick={() => { setOpen(false); onOpenParcel(p.trackingNumber) }} className="flex w-full items-start gap-2 rounded-lg bg-paper px-3 py-2 text-left"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" /><span className="min-w-0"><b className="block truncate">{p.recipientName}</b><span className="block truncate text-xs text-mute">{p.address}</span></span></button></li>)}</ul>}
                <p className="mt-1.5 text-[11px] text-mute">{m.at.toLocaleTimeString('fr-TN', { hour: '2-digit', minute: '2-digit' })}</p>
              </div>))}
          </div>
          <footer className="border-t border-line p-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
            <button disabled={!onDuty || !position || checking} onClick={async () => { if (!position) return; setChecking(true); await check(position, true); setChecking(false) }}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold disabled:opacity-50"><Navigation className="h-4 w-4" />{checking ? 'Recherche…' : 'Vérifier ma zone maintenant'}</button>
          </footer>
        </div>
      </div>}
    </>
  )
}
