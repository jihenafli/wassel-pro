/**
 * Rapprochement « où est le livreur ? » ↔ « quels colis sont dans ce quartier ? ».
 * Fonction pure et testée : le lieu (quartier, ville…) vient du géocodage inverse de la position GPS,
 * les colis ont une adresse libre (« sousse sahloule »). On compare donc des textes normalisés, avec tolérance
 * sur les variantes d'écriture (sahloul / sahloule).
 */
export interface ZoneShipment { id: string; address?: string | null; delegation?: string | null; governorate?: string | null }
export interface ZoneMatch { place: string; shipmentIds: string[] }

const STOP = new Set(['gouvernorat', 'governorate', 'delegation', 'municipalite', 'tunisie', 'tunisia', 'cite', 'rue', 'avenue', 'route', 'de', 'la', 'le', 'les', 'du', 'des', 'el', 'al', 'ben', 'bir'])

export function normalizeText(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}
const words = (s: string) => normalizeText(s).split(' ').filter((w) => w && !STOP.has(w))

function placeMatches(place: string, haystack: string): boolean {
  const norm = normalizeText(place)
  if (norm.length < 4) return false
  if (` ${haystack} `.includes(` ${norm} `) || haystack.includes(norm)) return true
  const tokens = words(place); const hay = haystack.split(' ')
  // Tolérance d'écriture : « sahloul » ↔ « sahloule » (préfixe commun d'au moins 5 lettres).
  return tokens.length > 0 && tokens.every((t) => t.length >= 5 && hay.some((w) => w.length >= 5 && (w.startsWith(t) || t.startsWith(w))))
}

/**
 * `places` : noms de lieux du plus précis (quartier) au plus large (gouvernorat).
 * Retourne, pour le lieu le plus précis qui correspond à au moins un colis, la liste de ces colis.
 */
export function matchShipmentsToPlaces(places: string[], shipments: ZoneShipment[]): ZoneMatch | null {
  const hay = shipments.map((s) => ({ id: s.id, text: normalizeText([s.address, s.delegation, s.governorate].filter(Boolean).join(' ')) }))
  const seen = new Set<string>()
  for (const place of places) {
    const key = normalizeText(place); if (!key || seen.has(key)) continue; seen.add(key)
    const ids = hay.filter((h) => placeMatches(place, h.text)).map((h) => h.id)
    if (ids.length) return { place, shipmentIds: ids }
  }
  return null
}
