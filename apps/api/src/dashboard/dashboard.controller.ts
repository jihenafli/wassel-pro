import { Controller, Get, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { calculateCOD } from '@wassel/shared'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { DbService } from '../common/database/db.service'

function resolveRange(range?: string, from?: string, to?: string): { from: string; to: string } {
  const today = new Date()
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const shift = (days: number) => { const d = new Date(today); d.setDate(d.getDate() - days); return iso(d) }
  if (range === 'custom' && from && to) return { from, to }
  if (range === 'week') return { from: shift(6), to: iso(today) }
  if (range === 'month') return { from: shift(29), to: iso(today) }
  return { from: iso(today), to: iso(today) }
}

@ApiTags('Tableau de bord')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly db: DbService) {}

  @Get('stats') @RequirePermissions('dashboard.read')
  async stats(@Auth() ctx: AuthContext, @Query('range') range?: string, @Query('from') from?: string, @Query('to') to?: string) {
    const r = resolveRange(range, from, to)
    return this.db.tenant(ctx.companyId, async (tx) => {
      const period = `s.created_at >= $1::date AND s.created_at < ($2::date + 1) AND s.deleted = false`
      const { rows: [kpi] } = await tx.query(`
        SELECT count(*) AS total,
               count(*) FILTER (WHERE status = 'CREATED') AS created,
               count(*) FILTER (WHERE status = 'OUT_FOR_DELIVERY') AS out_for_delivery,
               count(*) FILTER (WHERE status = 'DELIVERED') AS delivered,
               count(*) FILTER (WHERE status = 'DELIVERY_FAILED') AS failed,
               count(*) FILTER (WHERE status = 'RETURNED') AS returned
          FROM shipments s WHERE ${period}`, [r.from, r.to])
      const closed = kpi.delivered + kpi.failed + kpi.returned
      const { rows: perDay } = await tx.query(`
        SELECT to_char(d::date, 'YYYY-MM-DD') AS day,
               count(s.id) AS created, count(s.id) FILTER (WHERE s.status = 'DELIVERED') AS delivered
          FROM generate_series($1::date, $2::date, interval '1 day') d
          LEFT JOIN shipments s ON s.created_at::date = d::date AND s.deleted = false
         GROUP BY d ORDER BY d`, [r.from, r.to])
      const { rows: drivers } = await tx.query(`
        SELECT d.id, d.first_name || ' ' || d.last_name AS name,
               count(s.id) FILTER (WHERE s.status = 'DELIVERED') AS delivered,
               count(s.id) FILTER (WHERE s.status = 'DELIVERY_FAILED') AS failed
          FROM drivers d LEFT JOIN shipments s ON s.assigned_driver_id = d.id AND s.deleted = false
               AND s.updated_at >= $1::date AND s.updated_at < ($2::date + 1)
         WHERE d.deleted = false GROUP BY d.id ORDER BY delivered DESC LIMIT 8`, [r.from, r.to])
      // COD à encaisser : colis en livraison. Le calcul passe par la règle centralisée (jamais dupliquée en SQL).
      const { rows: out } = await tx.query(`
        SELECT cod_amount, delivery_fee, fee_payer, count(*) AS n FROM shipments
         WHERE status = 'OUT_FOR_DELIVERY' AND deleted = false GROUP BY 1,2,3`)
      const toCollect = out.reduce((sum, o) => sum + calculateCOD({ codAmount: o.cod_amount, deliveryFee: o.delivery_fee, feePayer: o.fee_payer }).amountCollected * o.n, 0)
      const { rows: [fin] } = await tx.query(`
        SELECT COALESCE((SELECT sum(amount_collected) FROM cod_transactions WHERE status = 'COLLECTED'), 0) AS with_drivers,
               COALESCE((SELECT sum(net_due_client) FROM cod_transactions WHERE status = 'REMITTED'), 0)
                 + COALESCE((SELECT sum(net_due - amount_paid) FROM client_settlements), 0) AS payable_to_clients`)
      return {
        range: r,
        kpi: { total: kpi.total, created: kpi.created, outForDelivery: kpi.out_for_delivery, delivered: kpi.delivered, failed: kpi.failed, returned: kpi.returned,
               deliveryRate: closed ? Math.round((kpi.delivered / closed) * 1000) / 10 : null },
        cod: { toCollect, withDrivers: fin.with_drivers, payableToClients: fin.payable_to_clients },
        perDay: perDay.map((p) => ({ day: p.day, created: p.created, delivered: p.delivered })),
        drivers: drivers.map((d) => ({ id: d.id, name: d.name, delivered: d.delivered, failed: d.failed })),
      }
    })
  }
}
