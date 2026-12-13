import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import * as argon2 from 'argon2'
import type { RoleKey } from '@wassel/shared'
import { DbService, Tx, toCamel } from '../common/database/db.service'
import type { AuthContext } from '../common/auth/auth.types'
import { audit } from '../common/util/audit'

export interface NewUser { email: string; password: string; firstName: string; lastName: string; phone?: string; role: RoleKey; clientId?: string }

@Injectable()
export class UsersService {
  constructor(private readonly db: DbService) {}

  list(ctx: AuthContext) {
    return this.db.query(ctx.companyId, `
      SELECT u.id, u.email, u.first_name, u.last_name, u.phone, u.is_active, u.last_login_at, u.created_at,
             COALESCE(array_agg(r.key) FILTER (WHERE r.key IS NOT NULL), '{}') AS roles
        FROM users u
        LEFT JOIN user_roles ur ON ur.user_id = u.id
        LEFT JOIN roles r ON r.id = ur.role_id
       WHERE u.deleted = false
       GROUP BY u.id ORDER BY u.created_at`)
  }

  /** Création d'un compte dans la société de l'appelant (utilisée aussi pour livreurs et boutiques). */
  async createInTx(tx: Tx, companyId: string, input: NewUser) {
    const hash = await argon2.hash(input.password, { type: argon2.argon2id })
    try {
      const { rows } = await tx.query(
        `INSERT INTO users (company_id, email, password_hash, first_name, last_name, phone, client_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, email, first_name, last_name`,
        [companyId, input.email.toLowerCase(), hash, input.firstName, input.lastName, input.phone ?? null, input.clientId ?? null],
      )
      const role = await tx.query('SELECT id FROM roles WHERE key = $1', [input.role])
      if (!role.rows[0]) throw new BadRequestException('Rôle introuvable')
      await tx.query('INSERT INTO user_roles (company_id, user_id, role_id) VALUES ($1, $2, $3)', [companyId, rows[0].id, role.rows[0].id])
      return toCamel(rows[0])
    } catch (error: any) {
      if (error?.code === '23505') throw new ConflictException('Cette adresse e-mail est déjà utilisée.')
      throw error
    }
  }

  create(ctx: AuthContext, input: NewUser) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const user = await this.createInTx(tx, ctx.companyId, input)
      await audit(tx, ctx.companyId, ctx.userId, 'user.created', 'users', user.id, { role: input.role }, ctx.ip)
      return user
    })
  }

  setActive(ctx: AuthContext, id: string, isActive: boolean) {
    if (id === ctx.userId) throw new BadRequestException('Vous ne pouvez pas désactiver votre propre compte.')
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows } = await tx.query('UPDATE users SET is_active = $1 WHERE id = $2 AND deleted = false RETURNING id, is_active', [isActive, id])
      if (!rows[0]) throw new NotFoundException('Utilisateur introuvable')
      if (!isActive) await tx.query('DELETE FROM sessions WHERE user_id = $1', [id])
      await audit(tx, ctx.companyId, ctx.userId, isActive ? 'user.activated' : 'user.deactivated', 'users', id, undefined, ctx.ip)
      return toCamel(rows[0])
    })
  }
}
