'use client'

import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { SHIPMENT_STATUS_LABELS, type ShipmentStatus } from '@wassel/shared'

interface Driver { id: string; firstName: string; lastName: string; lat: number | null; lng: number | null; lastSeen: string | null }
interface Trail { points: { lat: number; lng: number }[]; stops: { lat: number; lng: number; newStatus: string; trackingNumber: string; recipientName: string; reason?: string | null; comment?: string | null }[] }

const pin = (html: string, cls: string) => L.divIcon({ html: `<div class="${cls}">${html}</div>`, className: '', iconSize: [34, 34], iconAnchor: [17, 17] })
const initials = (d: Driver) => `${d.firstName[0] ?? ''}${d.lastName[0] ?? ''}`.toUpperCase()
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

/** Carte OpenStreetMap : dernière position de chaque livreur + parcours du jour du livreur sélectionné. */
export default function FleetMap({ drivers, selected, trail, onSelect }: { drivers: Driver[]; selected: string | null; trail?: Trail; onSelect: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map | null>(null); const layer = useRef<L.LayerGroup | null>(null)

  useEffect(() => {
    if (!el.current || map.current) return
    map.current = L.map(el.current, { zoomControl: true }).setView([34.0, 9.6], 6)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => { map.current?.remove(); map.current = null }
  }, [])

  useEffect(() => {
    const m = map.current, g = layer.current; if (!m || !g) return
    g.clearLayers(); const bounds: L.LatLngExpression[] = []
    for (const d of drivers) {
      if (d.lat == null || d.lng == null) continue
      const sel = d.id === selected
      const mk = L.marker([d.lat, d.lng], { icon: pin(initials(d), `fleet-pin ${sel ? 'fleet-pin-sel' : ''}`), title: `${d.firstName} ${d.lastName}` }).on('click', () => onSelect(d.id)).addTo(g)
      mk.bindTooltip(`${esc(d.firstName)} ${esc(d.lastName)}`, { direction: 'top', offset: [0, -14] })
      if (!selected || sel) bounds.push([d.lat, d.lng])
    }
    if (trail && selected) {
      if (trail.points.length > 1) L.polyline(trail.points.map((p) => [p.lat, p.lng] as [number, number]), { color: '#16b8a6', weight: 4, opacity: 0.85 }).addTo(g)
      trail.points.forEach((p) => bounds.push([p.lat, p.lng]))
      trail.stops.forEach((s, i) => {
        L.marker([s.lat, s.lng], { icon: pin(String(i + 1), 'fleet-stop') }).addTo(g)
          .bindPopup(`<b>${esc(s.recipientName)}</b><br>${esc(s.trackingNumber)}<br>${esc(SHIPMENT_STATUS_LABELS[s.newStatus as ShipmentStatus] ?? s.newStatus)}${s.comment ? `<br><i>${esc(s.comment)}</i>` : ''}`)
        bounds.push([s.lat, s.lng])
      })
    }
    if (bounds.length) m.fitBounds(L.latLngBounds(bounds), { padding: [50, 50], maxZoom: 15 })
  }, [drivers, selected, trail, onSelect])

  return <div ref={el} className="h-full min-h-[420px] w-full rounded-2xl" role="application" aria-label="Carte des livreurs" />
}
