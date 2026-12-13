/** Conversions millimes <-> dinars (affichage uniquement ; le stockage reste en millimes entiers). */

export function millimesToDT(millimes: number): string {
  return (millimes / 1000).toLocaleString('fr-TN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
}

export function formatDT(millimes: number): string {
  return `${millimesToDT(millimes)} DT`
}

/** Accepte "12", "12,5", "12.500" et renvoie des millimes entiers. Renvoie null si invalide. */
export function parseDTToMillimes(input: string | number): number | null {
  const normalized = String(input).trim().replace(/\s/g, '').replace(',', '.')
  if (normalized === '') return 0
  if (!/^\d+(\.\d{1,3})?$/.test(normalized)) return null
  return Math.round(parseFloat(normalized) * 1000)
}
