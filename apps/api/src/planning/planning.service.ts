import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { DbService, toCamelRows } from '../common/database/db.service'
import { AuthContext, isDriver } from '../common/auth/auth.types'
import { audit } from '../common/util/audit'

const CLOSED = ['DELIVERED', 'CANCELLED', 'RETURNED']
const TODAY = `(now() AT TIME ZONE 'Africa/Tunis')::date`

@Injectable()
export class PlanningService {
  constructor(private readonly db: DbService) {}

  /** Un livreur ne planifie que pour lui-même ; le personnel de gestion désigne le livreur. */
  private driverFor(ctx: AuthContext, requested?: string): string | undefined {
    if (isDriver(ctx)) {
      if (!ctx.driverId) throw new ForbiddenException("Aucun profil livreur n'est rattaché à ce compte.")
      return ctx.driverId
    }
    return requested
  }

  async day(ctx: AuthContext, date: string, driverId?: string, includeRemoved = false) {
    const driver = this.driverFor(ctx, driverId)
    const params: any[] = [date]; let extra = ''
    if (driver) { params.push(driver); extra = ` AND p.driver_id = $2` }
    return this.db.query(ctx.companyId, `
      SELECT p.id, p.driver_id, p.plan_date, p.position, p.added_at, p.removed_at,
             d.first_name || ' ' || d.last_name AS driver_name,
             s.id AS shipment_id, s.tracking_number, s.recipient_name, s.governorate, s.delegation, s.address, s.status, s.cod_amount,
             ua.first_name || ' ' || COALESCE(ua.last_name, '') AS added_by_name,
             ur.first_name || ' ' || COALESCE(ur.last_name, '') AS removed_by_name
        FROM driver_plan_items p
        JOIN drivers d ON d.id = p.driver_id
        JOIN shipments s ON s.id = p.shipment_id
        JOIN users ua ON ua.id = p.added_by
        LEFT JOIN users ur ON ur.id = p.removed_by
       WHERE p.plan_date = $1::date ${includeRemoved ? '' : 'AND p.removed_at IS NULL'}${extra}
       ORDER BY d.first_name, p.removed_at NULLS FIRST, p.position, p.added_at`, params)
  }

  /** Nombre de colis planifiés par jour d'un mois (points sur le calendrier). */
  async calendar(ctx: AuthContext, month: string, driverId?: string) {
    if (!/^\d{4}-\d{2}$/.test(month)) throw new BadRequestException('Mois invalide (AAAA-MM).')
    const driver = this.driverFor(ctx, driverId)
    const params: any[] = [`${month}-01`]; let extra = ''
    if (driver) { params.push(driver); extra = ' AND driver_id = $2' }
    return this.db.query(ctx.companyId, `
      SELECT plan_date::text AS day, count(*) AS count FROM driver_plan_items
       WHERE removed_at IS NULL AND plan_date >= $1::date AND plan_date < ($1::date + interval '1 month')${extra}
       GROUP BY plan_date ORDER BY plan_date`, params)
  }

  /** Colis du livreur pas encore planifiés (ce sont ceux que le « + » propose d'ajouter). */
  async available(ctx: AuthContext, driverId?: string) {
    const driver = this.driverFor(ctx, driverId)
    if (!driver) throw new BadRequestException('Précisez le livreur.')
    return this.db.query(ctx.companyId, `
      SELECT s.id, s.tracking_number, s.recipient_name, s.governorate, s.delegation, s.address, s.status, s.cod_amount
        FROM shipments s
       WHERE s.assigned_driver_id = $1 AND s.deleted = false AND s.status <> ALL($2::text[])
         AND NOT EXISTS (SELECT 1 FROM driver_plan_items p WHERE p.shipment_id = s.id AND p.removed_at IS NULL)
       ORDER BY s.created_at`, [driver, CLOSED])
  }

  add(ctx: AuthContext, input: { shipmentIds: string[]; date: string; driverId?: string }) {
    const driver = this.driverFor(ctx, input.driverId)
    if (!driver) throw new BadRequestException('Précisez le livreur.')
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows: [{ today }] } = await tx.query(`SELECT ${TODAY}::text AS today`)
      if (input.date < today) throw new BadRequestException('Impossible de planifier un jour passé.')
      const ids = [...new Set(input.shipmentIds)]
      const { rows: ok } = await tx.query(
        `SELECT s.id FROM shipments s WHERE s.id = ANY($1::uuid[]) AND s.assigned_driver_id = $2 AND s.deleted = false AND s.status <> ALL($3::text[])
            AND NOT EXISTS (SELECT 1 FROM driver_plan_items p WHERE p.shipment_id = s.id AND p.removed_at IS NULL)`,
        [ids, driver, CLOSED])
      if (ok.length !== ids.length) throw new BadRequestException("Certains colis ne peuvent pas être planifiés : non affectés à ce livreur, déjà clôturés ou déjà planifiés.")
      const { rows: [{ max }] } = await tx.query(`SELECT COALESCE(max(position), 0) AS max FROM driver_plan_items WHERE driver_id = $1 AND plan_date = $2::date AND removed_at IS NULL`, [driver, input.date])
      let pos = max
      for (const id of ids) {
        pos += 1
        await tx.query(`INSERT INTO driver_plan_items (company_id, driver_id, shipment_id, plan_date, position, added_by) VALUES ($1,$2,$3,$4::date,$5,$6)`, [ctx.companyId, driver, id, input.date, pos, ctx.userId])
      }
      await audit(tx, ctx.companyId, ctx.userId, 'planning.added', 'driver_plan_items', null, { driverId: driver, date: input.date, count: ids.length }, ctx.ip)
      return { added: ids.length, date: input.date }
    })
  }

  remove(ctx: AuthContext, id: string) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows: [item] } = await tx.query('SELECT id, driver_id, plan_date::text AS plan_date FROM driver_plan_items WHERE id = $1 AND removed_at IS NULL FOR UPDATE', [id])
      if (!item || (isDriver(ctx) && item.driver_id !== ctx.driverId)) throw new NotFoundException('Ligne de planning introuvable')
      await tx.query('UPDATE driver_plan_items SET removed_at = now(), removed_by = $1 WHERE id = $2', [ctx.userId, id])
      await audit(tx, ctx.companyId, ctx.userId, 'planning.removed', 'driver_plan_items', id, { driverId: item.driver_id, date: item.plan_date }, ctx.ip)
      return { id, removed: true }
    })
  }
}
