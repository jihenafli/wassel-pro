import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import * as argon2 from 'argon2'
import { randomBytes, randomUUID } from 'crypto'
import { bootstrapCompany } from '@wassel/database'
import type { LoginInput, RegisterInput, RegisterRequest, SessionUser } from '@wassel/shared'
import { DEFAULT_BRANDING } from '@wassel/shared'
import { env } from '../config/env'
import { DbService, Tx } from '../common/database/db.service'
import { hashToken } from '../common/auth/session.guard'
import type { AuthContext } from '../common/auth/auth.types'
import { audit } from '../common/util/audit'
import { randomSuffix, slugify } from '../common/util/helpers'
import { UsersService } from '../users/users.service'

const MAX_FAILED_PER_EMAIL = 5
const MAX_FAILED_PER_IP = 30
const LOCK_WINDOW_MINUTES = 15
// Hash factice : le temps de vérification reste identique que le compte existe ou non.
let dummyHash: Promise<string> | undefined
const getDummyHash = () => (dummyHash ??= argon2.hash('wassel-dummy-password', { type: argon2.argon2id }))

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)
  constructor(private readonly db: DbService, private readonly jwt: JwtService, private readonly users: UsersService) {}

  // ------------------------------------------------------------------ inscription
  /** Trois types de compte : ADMIN (crée une société), DRIVER / SHOP (rejoignent une société, validation requise). */
  async register(input: RegisterRequest, ip?: string, userAgent?: string): Promise<{ token?: string; user?: SessionUser; pending?: boolean; companyName?: string }> {
    if (input.accountType === 'ADMIN') return this.registerCompany(input, ip, userAgent)
    const [row] = await this.db.system<{ id: string | null }>('SELECT public_company_id($1) AS id', [input.companyCode])
    if (!row?.id) throw new NotFoundException('Code de société introuvable. Demandez-le à votre société de livraison.')
    const companyId = row.id
    const [brand] = await this.db.system<{ b: { name: string } }>('SELECT public_company_branding($1) AS b', [input.companyCode])
    await this.db.tenant(companyId, async (tx) => {
      if (input.accountType === 'DRIVER') {
        const user = await this.users.createInTx(tx, companyId, { email: input.email, password: input.password, firstName: input.firstName, lastName: input.lastName, phone: input.phone, role: 'DRIVER', approvalStatus: 'PENDING' })
        await tx.query('UPDATE users SET is_active = false WHERE id = $1', [user.id])
        await tx.query(`INSERT INTO drivers (company_id, user_id, first_name, last_name, phone, email, is_active) VALUES ($1,$2,$3,$4,$5,$6,false)`,
          [companyId, user.id, input.firstName, input.lastName, input.phone, input.email])
        await audit(tx, companyId, user.id, 'registration.requested', 'users', user.id, { type: 'DRIVER' }, ip)
      } else {
        const { rows: [client] } = await tx.query(
          `INSERT INTO clients (company_id, name, email, phone, city, is_active) VALUES ($1,$2,$3,$4,$5,false) RETURNING id`,
          [companyId, input.shopName, input.email, input.phone, input.city ?? null])
        const user = await this.users.createInTx(tx, companyId, { email: input.email, password: input.password, firstName: input.contactName || input.shopName, lastName: '', phone: input.phone, role: 'CLIENT', clientId: client.id, approvalStatus: 'PENDING' })
        await tx.query('UPDATE users SET is_active = false WHERE id = $1', [user.id])
        await audit(tx, companyId, user.id, 'registration.requested', 'users', user.id, { type: 'SHOP' }, ip)
      }
    })
    return { pending: true, companyName: brand?.b?.name }
  }

  private async registerCompany(input: RegisterInput, ip?: string, userAgent?: string) {
    const companyId = randomUUID()
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id })
    const base = slugify(input.companyName)

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const slug = attempt === 0 ? base : `${base}-${randomSuffix(4).toLowerCase()}`
      try {
        return await this.db.tenant(companyId, async (tx) => {
          const { adminUserId } = await bootstrapCompany(tx, {
            companyId, name: input.companyName, slug, email: input.email, phone: input.phone,
            admin: { email: input.email, passwordHash, firstName: input.firstName, lastName: input.lastName, phone: input.phone },
          })
          const token = await this.createSession(tx, companyId, adminUserId, ip, userAgent)
          await audit(tx, companyId, adminUserId, 'company.registered', 'companies', companyId, { slug }, ip)
          const user = await this.loadSessionUser(tx, companyId, adminUserId)
          return { token, user }
        })
      } catch (error: any) {
        if (error?.code === '23505') {
          if (String(error.constraint).includes('users_email')) throw new ConflictException('Cette adresse e-mail est déjà utilisée.')
          if (String(error.constraint).includes('slug')) continue // identifiant déjà pris : on retente avec un suffixe
        }
        throw error
      }
    }
    throw new ConflictException("Impossible de générer un identifiant de société unique. Réessayez avec un autre nom.")
  }

  // ------------------------------------------------------------------ connexion
  async login(input: LoginInput, ip?: string, userAgent?: string) {
    await this.assertNotLocked(input.email, ip)

    const [found] = await this.db.system<{
      userId: string; companyId: string; email: string; passwordHash: string
    }>('SELECT * FROM auth_find_user($1)', [input.email])

    const valid = await argon2.verify(found?.passwordHash ?? (await getDummyHash()), input.password).catch(() => false)
    const ok = !!found && valid
    await this.db.system('INSERT INTO login_attempts (email, ip_address, success) VALUES ($1, $2, $3)', [input.email, ip ?? null, ok])
    if (!ok) throw new UnauthorizedException('Adresse e-mail ou mot de passe incorrect.')
    // Le mot de passe est correct : on peut expliquer l'état du compte sans révéler quoi que ce soit à un inconnu.
    const f = found as any
    if (f.approvalStatus === 'PENDING') throw new ForbiddenException({ message: 'Votre inscription est en attente de validation par la société. Vous pourrez vous connecter dès qu’elle sera approuvée.', code: 'ACCOUNT_PENDING' })
    if (f.approvalStatus === 'REJECTED') throw new ForbiddenException({ message: 'Votre demande d’inscription a été refusée par la société.', code: 'ACCOUNT_REJECTED' })
    if (!f.isActive) throw new ForbiddenException({ message: 'Ce compte est désactivé. Contactez votre société.', code: 'ACCOUNT_DISABLED' })

    return this.db.tenant(found.companyId, async (tx) => {
      const token = await this.createSession(tx, found.companyId, found.userId, ip, userAgent)
      await tx.query('UPDATE users SET last_login_at = now() WHERE id = $1', [found.userId])
      await audit(tx, found.companyId, found.userId, 'auth.login', 'users', found.userId, undefined, ip)
      const user = await this.loadSessionUser(tx, found.companyId, found.userId)
      return { token, user }
    })
  }

  private async assertNotLocked(email: string, ip?: string) {
    const [row] = await this.db.system<{ byEmail: number; byIp: number }>(
      `SELECT
         count(*) FILTER (WHERE lower(email) = lower($1)) AS by_email,
         count(*) FILTER (WHERE ip_address = $2) AS by_ip
       FROM login_attempts
       WHERE success = false AND attempted_at > now() - make_interval(mins => $3)`,
      [email, ip ?? '', LOCK_WINDOW_MINUTES],
    )
    // Un succès récent ne remet pas le compteur à zéro volontairement : simple et sûr.
    if (row.byEmail >= MAX_FAILED_PER_EMAIL || row.byIp >= MAX_FAILED_PER_IP) {
      throw new HttpException({ message: `Trop de tentatives. Réessayez dans ${LOCK_WINDOW_MINUTES} minutes.`, code: 'TOO_MANY_ATTEMPTS' }, 429)
    }
  }

  // ------------------------------------------------------------------ session
  private async createSession(tx: Tx, companyId: string, userId: string, ip?: string, userAgent?: string): Promise<string> {
    const token = await this.jwt.signAsync({ sub: userId, cid: companyId, jti: randomUUID() })
    await tx.query(
      `INSERT INTO sessions (company_id, user_id, token_hash, expires_at, ip_address, user_agent)
       VALUES ($1, $2, $3, now() + make_interval(days => $4), $5, $6)`,
      [companyId, userId, hashToken(token), env.SESSION_TTL_DAYS, ip ?? null, (userAgent ?? '').slice(0, 300)],
    )
    return token
  }

  async logout(ctx: AuthContext, token: string) {
    await this.db.tenant(ctx.companyId, async (tx) => {
      await tx.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)])
      await audit(tx, ctx.companyId, ctx.userId, 'auth.logout', 'users', ctx.userId, undefined, ctx.ip)
    })
  }

  toSessionUser(ctx: AuthContext): SessionUser {
    return {
      id: ctx.userId, email: ctx.email, firstName: ctx.firstName, lastName: ctx.lastName,
      companyId: ctx.companyId, companySlug: ctx.company.slug, companyName: ctx.company.name,
      roles: ctx.roles, permissions: ctx.permissions, driverId: ctx.driverId, clientId: ctx.clientId,
      branding: { primaryColor: ctx.company.primaryColor, secondaryColor: ctx.company.secondaryColor, logoUrl: ctx.company.logoUrl, companyName: ctx.company.name },
    }
  }

  private async loadSessionUser(tx: Tx, companyId: string, userId: string): Promise<SessionUser> {
    const { rows } = await tx.query(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.client_id, c.slug, c.name, c.logo_url, c.primary_color, c.secondary_color,
              (SELECT d.id FROM drivers d WHERE d.user_id = u.id AND d.deleted = false) AS driver_id,
              COALESCE((SELECT array_agg(DISTINCT r.key) FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id), '{}') AS roles,
              COALESCE((SELECT array_agg(DISTINCT p.key) FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id
                         JOIN permissions p ON p.id = rp.permission_id WHERE ur.user_id = u.id), '{}') AS permissions
         FROM users u JOIN companies c ON c.id = u.company_id WHERE u.id = $1`,
      [userId],
    )
    const r = rows[0]
    return {
      id: r.id, email: r.email, firstName: r.first_name, lastName: r.last_name, companyId, companySlug: r.slug, companyName: r.name,
      roles: r.roles, permissions: r.permissions, driverId: r.driver_id, clientId: r.client_id,
      branding: { ...DEFAULT_BRANDING, primaryColor: r.primary_color, secondaryColor: r.secondary_color, logoUrl: r.logo_url, companyName: r.name },
    }
  }

  // ------------------------------------------------------------------ mots de passe
  /**
   * Génère un jeton de réinitialisation. Aucun service e-mail n'est livré dans le MVP :
   * en développement le lien est écrit dans les logs de l'API ; en production, brancher l'envoi ici.
   */
  async forgotPassword(email: string) {
    const token = randomBytes(32).toString('hex')
    const [row] = await this.db.system<{ created: boolean }>(
      `SELECT auth_request_password_reset($1, $2, now() + interval '1 hour') AS created`,
      [email, hashToken(token)],
    )
    if (row?.created) {
      this.logger.log(`[reset-password] lien pour ${email} : ${env.APP_URL}/reset-password?token=${token}`)
    }
    // Réponse identique que le compte existe ou non (pas d'énumération d'adresses).
    return { message: 'Si un compte correspond à cette adresse, un lien de réinitialisation a été envoyé.' }
  }

  async resetPassword(token: string, password: string) {
    const hash = await argon2.hash(password, { type: argon2.argon2id })
    const [row] = await this.db.system<{ ok: boolean }>('SELECT auth_reset_password($1, $2) AS ok', [hashToken(token), hash])
    if (!row?.ok) throw new BadRequestException('Lien invalide ou expiré. Refaites une demande de réinitialisation.')
    return { message: 'Mot de passe mis à jour. Vous pouvez vous connecter.' }
  }

  async changePassword(ctx: AuthContext, currentPassword: string, newPassword: string) {
    await this.db.tenant(ctx.companyId, async (tx) => {
      const { rows } = await tx.query('SELECT password_hash FROM users WHERE id = $1', [ctx.userId])
      if (!rows[0] || !(await argon2.verify(rows[0].password_hash, currentPassword).catch(() => false))) {
        throw new UnauthorizedException('Le mot de passe actuel est incorrect.')
      }
      await tx.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await argon2.hash(newPassword, { type: argon2.argon2id }), ctx.userId])
      await tx.query('DELETE FROM sessions WHERE user_id = $1 AND id <> $2', [ctx.userId, ctx.sessionId])
      await audit(tx, ctx.companyId, ctx.userId, 'auth.password_changed', 'users', ctx.userId, undefined, ctx.ip)
    })
    return { message: 'Mot de passe modifié. Vos autres sessions ont été déconnectées.' }
  }
}
