export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message) }
}

function csrfToken(): string | undefined {
  if (typeof document === 'undefined') return undefined
  return document.cookie.split('; ').find((c) => c.startsWith('csrf_token='))?.split('=')[1]
}

function messageOf(body: any, status: number): string {
  const m = body?.message
  if (Array.isArray(m)) return m.join(' · ')
  if (typeof m === 'string' && m) return m
  if (status === 429) return 'Trop de requêtes. Patientez un instant puis réessayez.'
  if (status >= 500) return 'Le serveur a rencontré une erreur. Réessayez dans un instant.'
  return `Erreur ${status}`
}

/** Toutes les requêtes passent par /api (même origine, relayées vers l'API par Next). La session vit dans un cookie HTTP-only. */
export async function api<T = any>(path: string, init: { method?: string; body?: unknown; form?: FormData; idempotencyKey?: string } = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers: Record<string, string> = {}
  let body: BodyInit | undefined
  if (init.form) body = init.form
  else if (init.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(init.body) }
  if (method !== 'GET') { const t = csrfToken(); if (t) headers['x-csrf-token'] = t }

  let res: Response
  try { res = await fetch(`/api${path}`, { method, headers, body, credentials: 'same-origin', cache: 'no-store' }) }
  catch { throw new ApiError('Connexion impossible. Vérifiez votre réseau.', 0, 'NETWORK') }

  if (res.status === 204) return undefined as T
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(messageOf(json, res.status), res.status, json?.code)
  return (json && 'data' in json ? json.data : json) as T
}

export const get = <T = any>(path: string) => api<T>(path)
export const post = <T = any>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body })
export const patch = <T = any>(path: string, body: unknown = {}) => api<T>(path, { method: 'PATCH', body })
export const del = <T = any>(path: string) => api<T>(path, { method: 'DELETE' })

/** Ouvre un PDF (GET) dans un nouvel onglet. */
export const openPdf = (path: string) => window.open(`/api${path}`, '_blank', 'noopener')

/** PDF généré à partir d'une requête POST (étiquettes groupées). */
export async function openPdfPost(path: string, body: unknown) {
  const t = csrfToken()
  const res = await fetch(`/api${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(t ? { 'x-csrf-token': t } : {}) }, body: JSON.stringify(body) })
  if (!res.ok) throw new ApiError('Impossible de générer le PDF.', res.status)
  window.open(URL.createObjectURL(await res.blob()), '_blank', 'noopener')
}
