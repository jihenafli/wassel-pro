import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common'
import type { CreateDriverSchema } from '@wassel/shared'
import type { z } from 'zod'
import { DbService, toCamel } from '../common/database/db.service'
import type { AuthContext } from '../common/auth/auth.types'
import { audit } from '../common/util/audit'
import { UsersService } from '../users/users.service'

type CreateDriver = z.infer<typeof CreateDriverSchema>

const STATS = `
  (SELECT count(*) FROM shipments s WHERE s.assigned_driver_id = d.id AND s.deleted = false
      AND s.status IN ('CREATED','PICKED_UP','AT_WAREHOUSE','OUT_FOR_DELIVERY','DELIVERY_FAILED')) AS active_shipments,
  (SELECT count(*) FROM shipments s WHERE s.assigned_driver_id = d.id AND s.deleted = false AND s.status = 'DELIVERED') AS delivered_count,
  (SELECT count(*) FROM shipments s WHERE s.assigned_driver_id = d.id AND s.deleted = false AND s.status = 'DELIVERY_FAILED') AS failed_count,
  COALESCE((SELECT sum(t.amount_collected) FROM cod_transactions t WHERE t.driver_id = d.id), 0) AS cash_collected,
  COALESCE((SELECT sum(t.amount_collected) FROM cod_transactions t WHERE t.driver_id = d.id AND t.status <> 'COLLECTED'), 0) AS cash_remitted`

@Injectable()
export class DriversService {
  constructor(private readonly db: DbService, private readonly users: UsersService) {}

  async list(ctx: AuthContext) {
    const rows = await this.db.query<any>(ctx.companyId, `SELECT d.*, ${STATS} FROM drivers d WHERE d.deleted = false AND d.is_active = true ORDER BY d.created_at DESC`)
    return rows.map((r) => ({ ...r, cashRemaining: r.cashCollected - r.cashRemitted }))
  }

  create(ctx: AuthContext, input: CreateDriver) {
    if (input.password && !input.email) throw new BadRequestException("L'e-mail est requis pour créer un compte livreur.")
    return this.db.tenant(ctx.companyId, async (tx) => {
      let userId: string | null = null
      if (input.password && input.email) {
        const user = await this.users.createInTx(tx, ctx.companyId, { email: input.email, password: input.password, firstName: input.firstName, lastName: input.lastName, phone: input.phone, role: 'DRIVER' })
        userId = user.id
      }
      const { rows } = await tx.query(
        `INSERT INTO drivers (company_id, user_id, first_name, last_name, phone, email, license_no)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [ctx.companyId, userId, input.firstName, input.lastName, input.phone, input.email ?? null, input.licenseNo ?? null],
      )
      await audit(tx, ctx.companyId, ctx.userId, 'driver.created', 'drivers', rows[0].id, { withAccount: !!userId }, ctx.ip)
      return toCamel(rows[0])
    })
  }

  /** Récapitulatif du livreur connecté : sa journée et sa caisse (jamais celles d'un autre livreur). */
  async mySummary(ctx: AuthContext) {
    if (!ctx.driverId) throw new ForbiddenException("Aucun profil livreur n'est rattaché à ce compte.")
    const row = await this.db.one<any>(ctx.companyId, `
      SELECT
        (SELECT count(*) FROM shipments s WHERE s.assigned_driver_id = $1 AND s.deleted = false AND s.status IN ('CREATED','PICKED_UP','AT_WAREHOUSE','OUT_FOR_DELIVERY','DELIVERY_FAILED')) AS to_deliver,
        (SELECT count(*) FROM shipments s WHERE s.assigned_driver_id = $1 AND s.deleted = false AND s.status = 'DELIVERED' AND s.updated_at::date = (now() AT TIME ZONE 'Africa/Tunis')::date) AS delivered_today,
        COALESCE((SELECT sum(amount_collected) FROM cod_transactions WHERE driver_id = $1), 0) AS collected,
        COALESCE((SELECT sum(amount_collected) FROM cod_transactions WHERE driver_id = $1 AND status <> 'COLLECTED'), 0) AS remitted`, [ctx.driverId])
    return { toDeliver: row.toDeliver, deliveredToday: row.deliveredToday, collected: row.collected, remitted: row.remitted, remaining: row.collected - row.remitted }
  }
}
