import { timingSafeEqual } from 'crypto'
import type { NextFunction, Request, Response } from 'express'

export const CSRF_COOKIE = 'csrf_token'
// Routes publiques sans session préalable : il n'existe pas encore de cookie CSRF à comparer.
const EXEMPT = new Set(['/api/auth/login', '/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password'])

/** Protection CSRF « double submit cookie » : l'en-tête x-csrf-token doit égaler le cookie csrf_token. */
export function csrfMiddleware(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || EXEMPT.has(req.path)) return next()
  // Les clients non-navigateur (Bearer, sans cookie de session) ne sont pas exposés au CSRF.
  if (!req.cookies?.session && req.headers.authorization?.startsWith('Bearer ')) return next()

  const header = String(req.headers['x-csrf-token'] ?? '')
  const cookie = String(req.cookies?.[CSRF_COOKIE] ?? '')
  const valid = header.length > 0 && header.length === cookie.length && timingSafeEqual(Buffer.from(header), Buffer.from(cookie))
  if (!valid) {
    return res.status(403).json({ statusCode: 403, code: 'CSRF_INVALID', message: 'Jeton CSRF invalide. Rechargez la page.' })
  }
  next()
}
