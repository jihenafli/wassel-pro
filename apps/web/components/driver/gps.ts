'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { post } from '@/lib/api'

const KEY = 'wassel-gps-enabled'
const INTERVAL_MS = 30_000

/** Position ponctuelle (jointe aux changements de statut). Ne bloque jamais l'action : 4 s maximum. */
export function currentPosition(): Promise<{ lat: number; lng: number } | undefined> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(undefined)
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve(undefined), { timeout: 4000, maximumAge: 30_000, enableHighAccuracy: true })
  })
}

/**
 * Suivi GPS avec consentement explicite du livreur (bouton). La position n'est envoyée que tant que l'application est ouverte :
 * les navigateurs suspendent la géolocalisation en arrière-plan.
 */
export function useGpsReporting() {
  const [enabled, setEnabled] = useState(false); const [error, setError] = useState(''); const [lastSent, setLastSent] = useState<Date | null>(null)
  const last = useRef(0)
  useEffect(() => { if (localStorage.getItem(KEY) === '1') setEnabled(true) }, [])

  useEffect(() => {
    if (!enabled) return
    if (!navigator.geolocation) { setError('La géolocalisation n’est pas disponible sur cet appareil.'); setEnabled(false); return }
    const id = navigator.geolocation.watchPosition(async (p) => {
      if (Date.now() - last.current < INTERVAL_MS) return
      last.current = Date.now()
      try { await post('/fleet/locations', { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed ?? undefined }); setLastSent(new Date()); setError('') } catch { setError('Envoi impossible, nouvel essai automatique.') }
    }, (e) => { setError(e.code === 1 ? 'Permission de localisation refusée.' : 'Position indisponible.'); if (e.code === 1) { setEnabled(false); localStorage.removeItem(KEY) } }, { enableHighAccuracy: true, maximumAge: 15_000 })
    return () => navigator.geolocation.clearWatch(id)
  }, [enabled])

  const toggle = useCallback(() => setEnabled((v) => { const n = !v; if (n) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); return n }), [])
  return { enabled, toggle, error, lastSent }
}
