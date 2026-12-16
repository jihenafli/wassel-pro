import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import type { CreateClientSchema } from '@wassel/shared'
import type { z } from 'zod'
import { DbService, toCamel } from '../common/database/db.service'
import type { AuthContext } from '../common/auth/auth.types'
import { audit } from '../common/util/audit'
import { UsersService } from '../users/users.service'

type CreateClient = z.infer<typeof CreateClientSchema>

const BALANCES = `
  COALESCE((SELECT sum(t.net_due_client) FROM cod_transactions t WHERE t.client_id = c.id AND t.status = 'COLLECTED'), 0) AS cod_pending,
  COALESCE((SELECT sum(t.net_due_client) FROM cod_transactions t WHERE t.client_id = c.id AND t.status = 'REMITTED'), 0)
   + COALESCE((SELECT sum(s.net_due - s.amount_paid) FROM client_settlements s WHERE s.client_id = c.id), 0) AS cod_available,
  COALESCE((SELECT sum(s.amount_paid) FROM client_settlements s WHERE s.client_id = c.id), 0) AS cod_paid,
  (SELECT count(*) FROM shipments sh WHERE sh.client_id = c.id AND sh.deleted = false) AS shipments_count`

@Injectable()
export class ClientsService {
  constructor(private readonly db: DbService, private readonly users: UsersService) {}

  list(ctx: AuthContext, search?: string) {
    const params: any[] = []
    let where = 'c.deleted = false AND c.is_active = true'
    if (search?.trim()) { params.push(`%${search.trim()}%`); where += ` AND (c.name ILIKE $1 OR c.trade_name ILIKE $1 OR c.phone ILIKE $1 OR c.email ILIKE $1)` }
    return this.db.query(ctx.companyId, `SELECT c.*, ${BALANCES} FROM clients c WHERE ${where} ORDER BY c.created_at DESC`, params)
  }

  async get(ctx: AuthContext, id: string) {
    const row = await this.db.one(ctx.companyId, `SELECT c.*, ${BALANCES} FROM clients c WHERE c.id = $1 AND c.deleted = false`, [id])
    if (!row) throw new NotFoundException('Boutique introuvable')
    return row
  }

  create(ctx: AuthContext, input: CreateClient) {
    if (input.password && !input.email) throw new BadRequestException("L'e-mail est requis pour créer un accès boutique.")
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows } = await tx.query(
        `INSERT INTO clients (company_id, name, trade_name, email, phone, address, city, governorate, tax_identifier)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [ctx.companyId, input.name, input.tradeName ?? null, input.email ?? null, input.phone ?? null, input.address ?? null, input.city ?? null, input.governorate ?? null, input.taxIdentifier ?? null],
      )
      const client = rows[0]
      if (input.password && input.email) {
        await this.users.createInTx(tx, ctx.companyId, { email: input.email, password: input.password, firstName: input.name, lastName: '', role: 'CLIENT', clientId: client.id })
      }
      await audit(tx, ctx.companyId, ctx.userId, 'client.created', 'clients', client.id, { withAccount: !!input.password }, ctx.ip)
      return toCamel(client)
    })
  }
}
