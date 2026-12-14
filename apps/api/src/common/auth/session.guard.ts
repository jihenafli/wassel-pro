import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { createHash } from 'crypto'
import type { Permission, RoleKey } from '@wassel/shared'
import { DbService } from '../database/db.service'
import { IS_PUBLIC } from './decorators'
import type { AuthContext } from './auth.types'

export const SESSION_COOKIE = 'session'
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * Garde globale : toute route est protégée sauf @Public().
 * Le jeton signé (JWT) ne suffit pas : il doit correspondre à une session active en base (révocable).
 * Le companyId du contexte vient TOUJOURS de la session, jamais du frontend.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly jwt: JwtService, private readonly db: DbService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])
    if (isPublic) return true

    const req = context.switchToHttp().getRequest()
    const header = req.headers.authorization as string | undefined
    const token: string | undefined = req.cookies?.[SESSION_COOKIE] ?? (header?.startsWith('Bearer ') ? header.slice(7) : undefined)
    if (!token) throw new UnauthorizedException('Authentification requise')

    let payload: { sub: string; cid: string }
    try {
      payload = await this.jwt.verifyAsync(token)
    } catch {
      throw new UnauthorizedException('Session invalide ou expirée')
    }
    if (!payload?.sub || !payload?.cid) throw new UnauthorizedException('Session invalide')

    const ctx = await this.db.tenant(payload.cid, async (tx) => {
      const { rows } = await tx.query(
        `SELECT s.id AS session_id, u.id AS user_id, u.email, u.first_name, u.last_name, u.client_id,
                c.slug, c.name, c.logo_url, c.primary_color, c.secondary_color,
                (SELECT d.id FROM drivers d WHERE d.user_id = u.id AND d.deleted = false AND d.is_active = true) AS driver_id,
                COALESCE((SELECT array_agg(DISTINCT r.key) FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                           WHERE ur.user_id = u.id), '{}') AS roles,
                COALESCE((SELECT array_agg(DISTINCT p.key) FROM user_roles ur
                           JOIN role_permissions rp ON rp.role_id = ur.role_id
                           JOIN permissions p ON p.id = rp.permission_id
                          WHERE ur.user_id = u.id), '{}') AS permissions
           FROM sessions s
           JOIN users u ON u.id = s.user_id
           JOIN companies c ON c.id = u.company_id
                     WHERE s.token_hash = $1
            AND s.expires_at > now()
            AND u.id = $2
            AND s.company_id = $3
            AND u.company_id = $3
            AND u.deleted = false
            AND u.is_active = true
            AND c.is_active = true
            AND c.deleted = false`,
        [hashToken(token), payload.sub, payload.cid],
          // WHERE s.token_hash = $1 AND s.expires_at > now() AND u.id = $2
          //   AND u.deleted = false AND u.is_active = true AND c.is_active = true AND c.deleted = false`,
        // [hashToken(token), payload.sub],
      )
      return rows[0]
    })
    if (!ctx) throw new UnauthorizedException('Session expirée ou révoquée')

    const auth: AuthContext = {
      userId: ctx.user_id,
      companyId: payload.cid,
      email: ctx.email,
      firstName: ctx.first_name,
      lastName: ctx.last_name,
      roles: ctx.roles as RoleKey[],
      permissions: ctx.permissions as Permission[],
      driverId: ctx.driver_id,
      clientId: ctx.client_id,
      company: { slug: ctx.slug, name: ctx.name, logoUrl: ctx.logo_url, primaryColor: ctx.primary_color, secondaryColor: ctx.secondary_color },
      sessionId: ctx.session_id,
      ip: req.ip,
    }
    req.auth = auth
    req.sessionToken = token
    return true
  }
}
