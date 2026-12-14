import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { LocationSchema } from '@wassel/shared'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { DbService } from '../common/database/db.service'
import { zod } from '../common/http/zod.pipe'

const TODAY = `(now() AT TIME ZONE 'Africa/Tunis')::date`

/** Suivi GPS des livreurs : le livreur envoie sa position (consentement explicite dans l'app), la société la consulte. */
@ApiTags('Flotte')
@Controller('fleet')
export class FleetController {
  constructor(private readonly db: DbService) {}

  @Post('locations') @RequirePermissions('tracking.report')
  async report(@Auth() ctx: AuthContext, @Body(zod(LocationSchema)) body: ReturnType<typeof LocationSchema.parse>) {
    if (!ctx.driverId) throw new ForbiddenException("Aucun profil livreur n'est rattaché à ce compte.")
    // Une position toutes les 10 s au maximum par livreur (évite de saturer la base).
    const rows = await this.db.query(ctx.companyId, `
      INSERT INTO driver_locations (company_id, driver_id, lat, lng, accuracy, speed)
      SELECT $1, $2, $3, $4, $5, $6
       WHERE NOT EXISTS (SELECT 1 FROM driver_locations WHERE driver_id = $2 AND recorded_at > now() - interval '10 seconds')
      RETURNING id`, [ctx.companyId, ctx.driverId, body.lat, body.lng, body.accuracy ?? null, body.speed ?? null])
    return { recorded: rows.length > 0 }
  }

  /** Dernière position connue de chaque livreur + avancement du jour. */
  @Get('drivers') @RequirePermissions('tracking.read')
  drivers(@Auth() ctx: AuthContext) {
    return this.db.query(ctx.companyId, `
      SELECT d.id, d.first_name, d.last_name, d.phone, l.lat, l.lng, l.accuracy, l.recorded_at AS last_seen,
        (SELECT count(*) FROM shipments s WHERE s.assigned_driver_id = d.id AND s.deleted = false AND s.status IN ('CREATED','PICKED_UP','AT_WAREHOUSE','OUT_FOR_DELIVERY','DELIVERY_FAILED')) AS active_shipments,
        (SELECT count(*) FROM shipment_events e WHERE e.driver_id = d.id AND e.new_status = 'DELIVERED' AND (e.created_at AT TIME ZONE 'Africa/Tunis')::date = ${TODAY}) AS delivered_today,
        (SELECT count(*) FROM shipment_events e WHERE e.driver_id = d.id AND e.new_status = 'DELIVERY_FAILED' AND (e.created_at AT TIME ZONE 'Africa/Tunis')::date = ${TODAY}) AS failed_today,
        (SELECT count(*) FROM driver_plan_items p WHERE p.driver_id = d.id AND p.plan_date = ${TODAY} AND p.removed_at IS NULL) AS planned_today
        FROM drivers d
        LEFT JOIN LATERAL (SELECT lat, lng, accuracy, recorded_at FROM driver_locations WHERE driver_id = d.id ORDER BY recorded_at DESC LIMIT 1) l ON true
       WHERE d.deleted = false AND d.is_active = true ORDER BY d.first_name`)
  }

  /** Parcours d'un livreur sur une journée : positions + lieux des changements de statut. */
  @Get('drivers/:id/trail') @RequirePermissions('tracking.read')
  async trail(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Query('date') date?: string) {
    const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10)
    return this.db.tenant(ctx.companyId, async (tx) => {
      const points = await tx.query(
        `SELECT lat, lng, recorded_at FROM driver_locations WHERE driver_id = $1 AND (recorded_at AT TIME ZONE 'Africa/Tunis')::date = $2::date ORDER BY recorded_at LIMIT 3000`, [id, day])
      const stops = await tx.query(
        `SELECT e.lat, e.lng, e.new_status, e.reason, e.comment, e.created_at, s.tracking_number, s.recipient_name
           FROM shipment_events e JOIN shipments s ON s.id = e.shipment_id
          WHERE e.driver_id = $1 AND e.lat IS NOT NULL AND (e.created_at AT TIME ZONE 'Africa/Tunis')::date = $2::date ORDER BY e.created_at`, [id, day])
      const camel = (r: any) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()), v]))
      return { date: day, points: points.rows.map(camel), stops: stops.rows.map(camel) }
    })
  }
}
