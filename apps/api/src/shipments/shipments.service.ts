import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { calculateCOD, canTransition, type ChangeStatusInput, type CreateShipmentInput } from '@wassel/shared'
import { DbService, Tx, toCamel, toCamelRows } from '../common/database/db.service'
import { AuthContext, isClientRole, isDriver } from '../common/auth/auth.types'
import { audit } from '../common/util/audit'
import { clampPage, randomSuffix } from '../common/util/helpers'

const NIL = '00000000-0000-0000-0000-000000000000'
const DRIVER_STATUSES = ['PICKED_UP', 'AT_WAREHOUSE', 'OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED']
const CLOSED = ['DELIVERED', 'CANCELLED', 'RETURNED']

const COLUMNS: Record<string, string> = {
  clientId: 'client_id', recipientName: 'recipient_name', recipientPhone: 'recipient_phone', recipientPhone2: 'recipient_phone2',
  governorate: 'governorate', delegation: 'delegation', address: 'address', description: 'description', weightKg: 'weight_kg',
  declaredValue: 'declared_value', codAmount: 'cod_amount', deliveryFee: 'delivery_fee', feePayer: 'fee_payer',
  instructions: 'instructions', scheduledFor: 'scheduled_for',
}

@Injectable()
export class ShipmentsService {
  constructor(private readonly db: DbService) {}

  /** Restreint la visibilité selon le rôle : un livreur ne voit que ses colis, une boutique que les siens. */
  private scope(ctx: AuthContext, params: any[]): string[] {
    const where = ['s.deleted = false']
    if (isDriver(ctx)) { params.push(ctx.driverId ?? NIL); where.push(`s.assigned_driver_id = $${params.length}`) }
    else if (isClientRole(ctx)) { params.push(ctx.clientId); where.push(`s.client_id = $${params.length}`) }
    return where
  }

  async list(ctx: AuthContext, q: Record<string, any>) {
    const { page, pageSize, offset } = clampPage(q.page, q.pageSize)
    const params: any[] = []
    const where = this.scope(ctx, params)
    if (q.status) { params.push(String(q.status).split(',')); where.push(`s.status = ANY($${params.length}::text[])`) }
    if (q.clientId) { params.push(q.clientId); where.push(`s.client_id = $${params.length}`) }
    if (q.driverId) { params.push(q.driverId); where.push(`s.assigned_driver_id = $${params.length}`) }
    if (q.governorate) { params.push(q.governorate); where.push(`s.governorate = $${params.length}`) }
    if (q.unassigned === '1') where.push('s.assigned_driver_id IS NULL')
    if (q.from) { params.push(q.from); where.push(`s.created_at >= $${params.length}::date`) }
    if (q.to) { params.push(q.to); where.push(`s.created_at < ($${params.length}::date + 1)`) }
    if (q.search?.trim()) {
      params.push(`%${String(q.search).trim()}%`)
      where.push(`(s.tracking_number ILIKE $${params.length} OR s.recipient_name ILIKE $${params.length} OR s.recipient_phone ILIKE $${params.length} OR s.address ILIKE $${params.length})`)
    }
    const filter = where.join(' AND ')
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows: [{ total }] } = await tx.query(`SELECT count(*) AS total FROM shipments s WHERE ${filter}`, params)
      const { rows } = await tx.query(
        `SELECT s.*, c.name AS client_name, d.first_name || ' ' || d.last_name AS driver_name,
                (SELECT e.reason FROM shipment_events e WHERE e.shipment_id = s.id AND e.new_status = 'DELIVERY_FAILED' ORDER BY e.created_at DESC LIMIT 1) AS last_failure_reason,
                (SELECT e.comment FROM shipment_events e WHERE e.shipment_id = s.id AND e.new_status = 'DELIVERY_FAILED' ORDER BY e.created_at DESC LIMIT 1) AS last_failure_note
           FROM shipments s LEFT JOIN clients c ON c.id = s.client_id LEFT JOIN drivers d ON d.id = s.assigned_driver_id
          WHERE ${filter} ORDER BY s.created_at DESC LIMIT ${pageSize} OFFSET ${offset}`, params)
      const data = toCamelRows(rows).map((r: any) => (isClientRole(ctx) ? { ...r, driverName: null, assignedDriverId: null } : r))
      return { data, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
    })
  }

  async get(ctx: AuthContext, id: string) {
    const params: any[] = [id]
    const where = [...this.scope(ctx, params), 's.id = $1']
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows } = await tx.query(
        `SELECT s.*, c.name AS client_name, d.first_name || ' ' || d.last_name AS driver_name, d.phone AS driver_phone
           FROM shipments s LEFT JOIN clients c ON c.id = s.client_id LEFT JOIN drivers d ON d.id = s.assigned_driver_id
          WHERE ${where.join(' AND ')}`, params)
      if (!rows[0]) throw new NotFoundException('Colis introuvable')
      const events = await tx.query(
        `SELECT e.id, e.old_status, e.new_status, e.reason, e.comment, e.created_at, e.lat, e.lng,
                u.first_name || ' ' || COALESCE(u.last_name, '') AS user_name, d.first_name || ' ' || d.last_name AS driver_name
           FROM shipment_events e LEFT JOIN users u ON u.id = e.user_id LEFT JOIN drivers d ON d.id = e.driver_id
          WHERE e.shipment_id = $1 ORDER BY e.created_at`, [id])
      const cod = calculateCOD({ codAmount: rows[0].cod_amount, deliveryFee: rows[0].delivery_fee, feePayer: rows[0].fee_payer })
      const detail: any = { ...toCamel(rows[0]), events: toCamelRows(events.rows), cod }
      if (isClientRole(ctx)) {
        // La boutique voit le statut, le motif et la description d'échec, mais ni l'identité du livreur ni sa position GPS.
        detail.driverName = null; detail.driverPhone = null; detail.assignedDriverId = null
        detail.events = detail.events.map((e: any) => ({ ...e, userName: null, driverName: null, lat: null, lng: null }))
      }
      return detail
    })
  }

  private async resolveFee(tx: Tx, input: CreateShipmentInput, clientId?: string): Promise<number> {
    if (input.deliveryFee !== undefined) return input.deliveryFee
    if (clientId) {
      const { rows } = await tx.query('SELECT delivery_fee FROM client_pricing WHERE client_id = $1 AND governorate = $2', [clientId, input.governorate])
      if (rows[0]) return rows[0].delivery_fee
    }
    const { rows } = await tx.query('SELECT default_delivery_fee FROM company_settings LIMIT 1')
    return rows[0]?.default_delivery_fee ?? 0
  }

  /** Création unitaire. Utilisée aussi par l'import CSV (mêmes règles, un seul chemin). */
  async createInTx(tx: Tx, ctx: AuthContext, input: CreateShipmentInput) {
    let clientId = input.clientId
    if (isClientRole(ctx)) {
      if (clientId && clientId !== ctx.clientId) throw new ForbiddenException('Vous ne pouvez créer des colis que pour votre boutique.')
      clientId = ctx.clientId!
    }
    if (clientId) {
      const { rows } = await tx.query('SELECT 1 FROM clients WHERE id = $1 AND deleted = false', [clientId])
      if (!rows[0]) throw new BadRequestException('Boutique introuvable.')
    }
    const fee = await this.resolveFee(tx, input, clientId)
    const { rows: [seq] } = await tx.query(
      `UPDATE number_sequences SET current = current + 1 WHERE name = 'shipment_tracking' RETURNING prefix, current`)
    const tracking = `${seq.prefix}-${String(seq.current).padStart(6, '0')}-${randomSuffix(6)}`
    const { rows } = await tx.query(
      `INSERT INTO shipments (company_id, tracking_number, client_id, recipient_name, recipient_phone, recipient_phone2, governorate,
         delegation, address, description, weight_kg, declared_value, cod_amount, delivery_fee, fee_payer, instructions, scheduled_for, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING *`,
      [ctx.companyId, tracking, clientId ?? null, input.recipientName, input.recipientPhone, input.recipientPhone2 ?? null, input.governorate,
       input.delegation ?? null, input.address, input.description ?? null, input.weightKg ?? null, input.declaredValue ?? null,
       input.codAmount ?? 0, fee, input.feePayer ?? 'RECIPIENT', input.instructions ?? null, input.scheduledFor ?? null, ctx.userId])
    await tx.query(
      `INSERT INTO shipment_events (company_id, shipment_id, old_status, new_status, user_id, comment) VALUES ($1,$2,NULL,'CREATED',$3,'Colis créé')`,
      [ctx.companyId, rows[0].id, ctx.userId])
    return toCamel(rows[0])
  }

  create(ctx: AuthContext, input: CreateShipmentInput) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const shipment = await this.createInTx(tx, ctx, input)
      await audit(tx, ctx.companyId, ctx.userId, 'shipment.created', 'shipments', shipment.id, { tracking: shipment.trackingNumber }, ctx.ip)
      return shipment
    })
  }

  update(ctx: AuthContext, id: string, input: Partial<CreateShipmentInput>) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const params: any[] = [id]
      const where = [...this.scope(ctx, params).map((w) => w.replace(/\bs\./g, '')), 'id = $1']
      const { rows: [current] } = await tx.query(`SELECT status FROM shipments WHERE ${where.join(' AND ')} FOR UPDATE`, params)
      if (!current) throw new NotFoundException('Colis introuvable')
      if (current.status !== 'CREATED') throw new BadRequestException('Un colis ne peut plus être modifié une fois récupéré.')
      const sets: string[] = []; const values: any[] = []
      for (const [key, col] of Object.entries(COLUMNS)) {
        if (key === 'clientId' && isClientRole(ctx)) continue
        if ((input as any)[key] !== undefined) { values.push((input as any)[key]); sets.push(`${col} = $${values.length}`) }
      }
      if (!sets.length) throw new BadRequestException('Aucune modification fournie.')
      values.push(id)
      const { rows } = await tx.query(`UPDATE shipments SET ${sets.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
      await audit(tx, ctx.companyId, ctx.userId, 'shipment.updated', 'shipments', id, { fields: Object.keys(input) }, ctx.ip)
      return toCamel(rows[0])
    })
  }

  changeStatus(ctx: AuthContext, id: string, input: ChangeStatusInput) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      // Idempotence : rejouer la même action (réseau instable) ne crée jamais de doublon.
      if (input.idempotencyKey) {
        const ins = await tx.query(
          `INSERT INTO idempotency_keys (company_id, scope, key) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id`,
          [ctx.companyId, `shipment-status:${id}`, input.idempotencyKey])
        if (!ins.rows[0]) {
          const prev = await tx.query('SELECT response FROM idempotency_keys WHERE scope = $1 AND key = $2', [`shipment-status:${id}`, input.idempotencyKey])
          return { ...(prev.rows[0]?.response ?? { id }), replayed: true }
        }
      }

      const { rows: [s] } = await tx.query('SELECT * FROM shipments WHERE id = $1 AND deleted = false FOR UPDATE', [id])
      if (!s) throw new NotFoundException('Colis introuvable')
      const driverActor = isDriver(ctx)
      if (driverActor && s.assigned_driver_id !== ctx.driverId) throw new NotFoundException('Colis introuvable')
      if (isClientRole(ctx)) throw new ForbiddenException('Action non autorisée')
      if (driverActor && !DRIVER_STATUSES.includes(input.newStatus)) throw new ForbiddenException('Ce statut ne peut être posé que par un dispatcher.')

      if (!canTransition(s.status, input.newStatus)) throw new BadRequestException(`Transition non autorisée : ${s.status} → ${input.newStatus}`)
      if (['OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED'].includes(input.newStatus) && !s.assigned_driver_id) {
        throw new BadRequestException("Affectez d'abord un livreur à ce colis.")
      }
      if (input.newStatus === 'DELIVERY_FAILED' && !input.reason) throw new BadRequestException("Le motif de l'échec est obligatoire.")

      const driverId = ctx.driverId ?? s.assigned_driver_id
      // Hors service, aucune position n'est conservée (même si l'appareil l'envoie).
      let location = input.location
      if (location && driverActor) {
        const { rows: duty } = await tx.query(`SELECT 1 FROM driver_shifts WHERE driver_id = $1 AND ended_at IS NULL AND started_at > now() - interval '16 hours'`, [ctx.driverId])
        if (!duty[0]) location = undefined
      }
      await tx.query('UPDATE shipments SET status = $1 WHERE id = $2', [input.newStatus, id])
      await tx.query(
        `INSERT INTO shipment_events (company_id, shipment_id, old_status, new_status, user_id, driver_id, reason, comment, lat, lng)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [ctx.companyId, id, s.status, input.newStatus, ctx.userId, driverId, input.reason ?? null, input.comment ?? null, location?.lat ?? null, location?.lng ?? null])

      if (input.newStatus === 'DELIVERED' || input.newStatus === 'DELIVERY_FAILED') {
        await tx.query(
          `INSERT INTO delivery_attempts (company_id, shipment_id, driver_id, success, reason, note) VALUES ($1,$2,$3,$4,$5,$6)`,
          [ctx.companyId, id, driverId, input.newStatus === 'DELIVERED', input.reason ?? null, input.comment ?? null])
      }
      if (input.newStatus === 'DELIVERED') {
        // Règles COD centralisées dans @wassel/shared : jamais recalculées ailleurs.
        const cod = calculateCOD({ codAmount: s.cod_amount, deliveryFee: s.delivery_fee, feePayer: s.fee_payer })
        if (cod.amountCollected > 0) {
          const { rows: [t] } = await tx.query(
            `INSERT INTO cod_transactions (company_id, shipment_id, driver_id, client_id, amount_collected, cod_amount, delivery_fee, company_kept, net_due_client)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
            [ctx.companyId, id, s.assigned_driver_id, s.client_id, cod.amountCollected, cod.codAmount, cod.deliveryFee, cod.companyKept, cod.netDueClient])
          await tx.query(
            `INSERT INTO financial_ledger_entries (company_id, reference, kind, amount, description, entity, entity_id, author_id)
             VALUES ($1,$2,'COD_COLLECTED',$3,$4,'cod_transactions',$5,$6)`,
            [ctx.companyId, `COD-${s.tracking_number}`, cod.amountCollected, `Encaissement COD ${s.tracking_number}`, t.id, ctx.userId])
        }
      }
      await audit(tx, ctx.companyId, ctx.userId, 'shipment.status_changed', 'shipments', id, { from: s.status, to: input.newStatus, reason: input.reason }, ctx.ip)

      const response = { id, status: input.newStatus }
      if (input.idempotencyKey) {
        await tx.query('UPDATE idempotency_keys SET response = $1 WHERE scope = $2 AND key = $3', [JSON.stringify(response), `shipment-status:${id}`, input.idempotencyKey])
      }
      return response
    })
  }

  private async assignInTx(tx: Tx, ctx: AuthContext, shipmentId: string, driverId: string) {
    const { rows: [s] } = await tx.query('SELECT id, status, assigned_driver_id FROM shipments WHERE id = $1 AND deleted = false FOR UPDATE', [shipmentId])
    if (!s) throw new NotFoundException('Colis introuvable')
    if (CLOSED.includes(s.status)) throw new BadRequestException('Ce colis est clôturé : affectation impossible.')
    if (s.assigned_driver_id === driverId) return
    await tx.query('UPDATE shipment_assignments SET unassigned_at = now() WHERE shipment_id = $1 AND unassigned_at IS NULL', [shipmentId])
    await tx.query('UPDATE shipments SET assigned_driver_id = $1 WHERE id = $2', [driverId, shipmentId])
    await tx.query('INSERT INTO shipment_assignments (company_id, shipment_id, driver_id, assigned_by) VALUES ($1,$2,$3,$4)', [ctx.companyId, shipmentId, driverId, ctx.userId])
    await audit(tx, ctx.companyId, ctx.userId, s.assigned_driver_id ? 'shipment.reassigned' : 'shipment.assigned', 'shipments', shipmentId, { driverId }, ctx.ip)
  }

  assign(ctx: AuthContext, ids: string[], driverId: string) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows } = await tx.query('SELECT 1 FROM drivers WHERE id = $1 AND deleted = false AND is_active = true', [driverId])
      if (!rows[0]) throw new BadRequestException('Livreur introuvable ou inactif.')
      for (const id of ids) await this.assignInTx(tx, ctx, id, driverId)
      return { assigned: ids.length, driverId }
    })
  }

  remove(ctx: AuthContext, id: string) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows } = await tx.query(
        'UPDATE shipments SET deleted = true, deleted_at = now(), deleted_by = $1 WHERE id = $2 AND deleted = false RETURNING id', [ctx.userId, id])
      if (!rows[0]) throw new NotFoundException('Colis introuvable')
      await audit(tx, ctx.companyId, ctx.userId, 'shipment.deleted', 'shipments', id, undefined, ctx.ip)
      return { id, deleted: true }
    })
  }
}
