const cache = new Map<string, string[]>()

/**
 * Géocodage inverse (position → noms de lieux, du plus précis au plus large) via OpenStreetMap Nominatim.
 * Appelé rarement (au plus toutes les ~90 s par livreur). Pour un usage à grande échelle, remplacez par votre propre
 * service de géocodage : la politique d'usage de Nominatim limite les volumes.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<string[]> {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`
  const hit = cache.get(key); if (hit) return hit
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=16&accept-language=fr&lat=${lat}&lon=${lng}`, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return []
    const a = (await res.json()).address ?? {}
    const names = ['neighbourhood', 'suburb', 'quarter', 'city_district', 'village', 'hamlet', 'town', 'city', 'municipality', 'county', 'state_district', 'state']
      .map((k) => a[k]).filter((v: unknown): v is string => typeof v === 'string' && v.length > 0)
    cache.set(key, names); return names
  } catch { return [] }
}

export const distanceMeters = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371000, rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
