'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, get, post } from '@/lib/api'

const INTERVAL_MS = 30_000
export interface Position { lat: number; lng: number; at: number }

/** Position ponctuelle (jointe aux changements de statut pendant le service). Ne bloque jamais l'action : 4 s maximum. */
export function currentPosition(): Promise<{ lat: number; lng: number } | undefined> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(undefined)
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve(undefined), { timeout: 4000, maximumAge: 30_000, enableHighAccuracy: true })
  })
}

/**
 * Service du livreur : « En service » / « Hors service ».
 * Le GPS n'est lu et envoyé QUE pendant un service ouvert ; hors service, aucune position n'est demandée au téléphone,
 * et le serveur refuse toute position reçue. La géolocalisation est suspendue par le navigateur si l'application n'est plus à l'écran.
 */
export function useDuty() {
  const [onDuty, setOnDuty] = useState(false); const [since, setSince] = useState<string | null>(null)
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false)
  const [error, setError] = useState(''); const [lastSent, setLastSent] = useState<Date | null>(null); const [position, setPosition] = useState<Position | null>(null)
  const last = useRef(0)

  useEffect(() => { get<{ onDuty: boolean; startedAt: string | null }>('/fleet/shift').then((s) => { setOnDuty(s.onDuty); setSince(s.startedAt) }).catch(() => undefined).finally(() => setLoading(false)) }, [])

  useEffect(() => {
    if (!onDuty) { setPosition(null); return }
    if (!navigator.geolocation) { setError('La géolocalisation n’est pas disponible sur cet appareil.'); return }
    const id = navigator.geolocation.watchPosition(async (p) => {
      setPosition({ lat: p.coords.latitude, lng: p.coords.longitude, at: Date.now() })
      if (Date.now() - last.current < INTERVAL_MS) return
      last.current = Date.now()
      try { await post('/fleet/locations', { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed ?? undefined }); setLastSent(new Date()); setError('') }
      catch (e) { if (e instanceof ApiError && e.code === 'OFF_DUTY') { setOnDuty(false); setSince(null) } else setError('Envoi impossible, nouvel essai automatique.') }
    }, (e) => setError(e.code === 1 ? 'Localisation refusée : autorisez-la dans les réglages du navigateur.' : 'Position indisponible.'), { enableHighAccuracy: true, maximumAge: 15_000 })
    return () => navigator.geolocation.clearWatch(id)
  }, [onDuty])

  const start = useCallback(async () => {
    setBusy(true); setError('')
    try {
      const s = await post<{ startedAt: string }>('/fleet/shift/start'); setOnDuty(true); setSince(s.startedAt); last.current = 0
      navigator.geolocation?.getCurrentPosition(() => undefined, () => undefined) // déclenche la demande d'autorisation au moment du clic
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }, [])
  const end = useCallback(async () => {
    setBusy(true)
    try { await post('/fleet/shift/end'); setOnDuty(false); setSince(null) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }, [])
  return { onDuty, since, loading, busy, error, lastSent, position, start, end }
}
