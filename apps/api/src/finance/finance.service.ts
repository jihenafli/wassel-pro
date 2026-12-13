import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { randomSuffix } from '../common/util/helpers'
import { DbService, toCamel, toCamelRows } from '../common/database/db.service'
import { AuthContext, isClientRole } from '../common/auth/auth.types'
import { audit } from '../common/util/audit'

const stamp = () => new Date().toISOString().slice(0, 10).replace(/-/g, '')

@Injectable()
export class FinanceService {
  constructor(private readonly db: DbService) {}

  // ------------------------------------------------------------------ vues
  async summary(ctx: AuthContext) {
    const row = await this.db.one<any>(ctx.companyId, `
      SELECT
        COALESCE((SELECT sum(amount_collected) FROM cod_transactions WHERE status = 'COLLECTED'), 0) AS cash_with_drivers,
        COALESCE((SELECT sum(amount_collected) FROM cod_transactions WHERE status <> 'COLLECTED'), 0) AS cash_remitted,
        COALESCE((SELECT sum(company_kept) FROM cod_transactions), 0) AS company_kept,
        COALESCE((SELECT sum(net_due_client) FROM cod_transactions WHERE status = 'REMITTED'), 0) AS to_settle,
        COALESCE((SELECT sum(net_due - amount_paid) FROM client_settlements), 0) AS settlements_unpaid,
        COALESCE((SELECT sum(amount_paid) FROM client_settlements), 0) AS paid_to_clients`)
    return { ...row, payableToClients: row.toSettle + row.settlementsUnpaid }
  }

  /** Espace boutique : uniquement le COD de SA boutique (en attente / disponible / déjà réglé). */
  async myCod(ctx: AuthContext) {
    if (!isClientRole(ctx)) throw new BadRequestException('Réservé aux comptes boutique.')
    const row = await this.db.one<any>(ctx.companyId, `
      SELECT
        COALESCE((SELECT sum(net_due_client) FROM cod_transactions WHERE client_id = $1 AND status = 'COLLECTED'), 0) AS pending,
        COALESCE((SELECT sum(net_due_client) FROM cod_transactions WHERE client_id = $1 AND status = 'REMITTED'), 0)
          + COALESCE((SELECT sum(net_due - amount_paid) FROM client_settlements WHERE client_id = $1), 0) AS available,
        COALESCE((SELECT sum(amount_paid) FROM client_settlements WHERE client_id = $1), 0) AS paid`, [ctx.clientId])
    return row
  }

  codTransactions(ctx: AuthContext, q: Record<string, any>) {
    const params: any[] = []; const where: string[] = ['true']
    if (q.status) { params.push(q.status); where.push(`t.status = $${params.length}`) }
    if (q.driverId) { params.push(q.driverId); where.push(`t.driver_id = $${params.length}`) }
    if (q.clientId) { params.push(q.clientId); where.push(`t.client_id = $${params.length}`) }
    return this.db.query(ctx.companyId, `
      SELECT t.*, s.tracking_number, s.recipient_name, d.first_name || ' ' || d.last_name AS driver_name, c.name AS client_name
        FROM cod_transactions t JOIN shipments s ON s.id = t.shipment_id JOIN drivers d ON d.id = t.driver_id LEFT JOIN clients c ON c.id = t.client_id
       WHERE ${where.join(' AND ')} ORDER BY t.collected_at DESC LIMIT 500`, params)
  }

  // ------------------------------------------------------------------ remise de caisse
  createCashCollection(ctx: AuthContext, input: { driverId: string; transactionIds: string[]; receivedAmount: number; note?: string }) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows: txs } = await tx.query(
        `SELECT id, amount_collected FROM cod_transactions WHERE id = ANY($1::uuid[]) AND driver_id = $2 AND status = 'COLLECTED' FOR UPDATE`,
        [input.transactionIds, input.driverId])
      if (txs.length !== new Set(input.transactionIds).size) {
        throw new BadRequestException('Certains encaissements sont introuvables, déjà remis, ou appartiennent à un autre livreur.')
      }
      // Le montant attendu est calculé par le serveur, jamais fourni par le client.
      const expected = txs.reduce((sum, t) => sum + t.amount_collected, 0)
      const variance = input.receivedAmount - expected
      const reference = `CC-${stamp()}-${randomSuffix(4)}`
      const { rows: [col] } = await tx.query(
        `INSERT INTO cash_collections (company_id, reference, driver_id, expected_amount, received_amount, variance, note, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [ctx.companyId, reference, input.driverId, expected, input.receivedAmount, variance, input.note ?? null, ctx.userId])
      for (const t of txs) {
        await tx.query('INSERT INTO cash_collection_items (company_id, collection_id, cod_transaction_id, amount) VALUES ($1,$2,$3,$4)', [ctx.companyId, col.id, t.id, t.amount_collected])
      }
      await tx.query(`UPDATE cod_transactions SET status = 'REMITTED', remitted_at = now() WHERE id = ANY($1::uuid[])`, [txs.map((t) => t.id)])
      await tx.query(
        `INSERT INTO financial_ledger_entries (company_id, reference, kind, amount, description, entity, entity_id, author_id)
         VALUES ($1,$2,'CASH_REMITTED',$3,$4,'cash_collections',$5,$6)`,
        [ctx.companyId, reference, input.receivedAmount, `Remise de caisse ${reference}`, col.id, ctx.userId])
      if (variance !== 0) {
        await tx.query(
          `INSERT INTO financial_ledger_entries (company_id, reference, kind, amount, description, entity, entity_id, author_id)
           VALUES ($1,$2,'CASH_VARIANCE',$3,$4,'cash_collections',$5,$6)`,
          [ctx.companyId, `${reference}-ECART`, variance, `Écart de caisse ${reference} (${variance > 0 ? 'excédent' : 'manquant'})`, col.id, ctx.userId])
      }
      await audit(tx, ctx.companyId, ctx.userId, 'finance.cash_collection', 'cash_collections', col.id, { expected, received: input.receivedAmount, variance }, ctx.ip)
      return toCamel(col)
    })
  }

  cashCollections(ctx: AuthContext) {
    return this.db.query(ctx.companyId, `
      SELECT c.*, d.first_name || ' ' || d.last_name AS driver_name, u.first_name || ' ' || COALESCE(u.last_name,'') AS created_by_name,
             (SELECT count(*) FROM cash_collection_items i WHERE i.collection_id = c.id) AS items_count
        FROM cash_collections c JOIN drivers d ON d.id = c.driver_id JOIN users u ON u.id = c.created_by
       ORDER BY c.created_at DESC LIMIT 100`)
  }

  // ------------------------------------------------------------------ règlements boutiques
  createSettlement(ctx: AuthContext, input: { clientId: string; transactionIds: string[] }) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows: txs } = await tx.query(
        `SELECT id, net_due_client FROM cod_transactions WHERE id = ANY($1::uuid[]) AND client_id = $2 AND status = 'REMITTED' FOR UPDATE`,
        [input.transactionIds, input.clientId])
      if (txs.length !== new Set(input.transactionIds).size) {
        throw new BadRequestException("Certains colis ne sont pas réglables : COD non remis par le livreur, déjà réglé, ou autre boutique.")
      }
      const netDue = txs.reduce((s, t) => s + t.net_due_client, 0)
      const reference = `REG-${stamp()}-${randomSuffix(4)}`
      const { rows: [st] } = await tx.query(
        `INSERT INTO client_settlements (company_id, reference, client_id, net_due, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [ctx.companyId, reference, input.clientId, netDue, ctx.userId])
      for (const t of txs) {
        await tx.query('INSERT INTO client_settlement_items (company_id, settlement_id, cod_transaction_id, amount) VALUES ($1,$2,$3,$4)', [ctx.companyId, st.id, t.id, t.net_due_client])
      }
      await tx.query(`UPDATE cod_transactions SET status = 'SETTLED' WHERE id = ANY($1::uuid[])`, [txs.map((t) => t.id)])
      await audit(tx, ctx.companyId, ctx.userId, 'finance.settlement_created', 'client_settlements', st.id, { netDue, count: txs.length }, ctx.ip)
      return toCamel(st)
    })
  }

  settlements(ctx: AuthContext) {
    const params: any[] = []; let where = 'true'
    if (isClientRole(ctx)) { params.push(ctx.clientId); where = 's.client_id = $1' }
    return this.db.query(ctx.companyId, `
      SELECT s.*, s.net_due - s.amount_paid AS remaining, c.name AS client_name,
             (SELECT count(*) FROM client_settlement_items i WHERE i.settlement_id = s.id) AS items_count
        FROM client_settlements s JOIN clients c ON c.id = s.client_id WHERE ${where} ORDER BY s.created_at DESC LIMIT 200`, params)
  }

  async settlementDetail(ctx: AuthContext, id: string) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const params: any[] = [id]; let extra = ''
      if (isClientRole(ctx)) { params.push(ctx.clientId); extra = ' AND s.client_id = $2' }
      const { rows: [s] } = await tx.query(`SELECT s.*, c.name AS client_name FROM client_settlements s JOIN clients c ON c.id = s.client_id WHERE s.id = $1${extra}`, params)
      if (!s) throw new NotFoundException('Règlement introuvable')
      const items = await tx.query(
        `SELECT i.amount, sh.tracking_number, sh.recipient_name, t.collected_at FROM client_settlement_items i
           JOIN cod_transactions t ON t.id = i.cod_transaction_id JOIN shipments sh ON sh.id = t.shipment_id WHERE i.settlement_id = $1 ORDER BY t.collected_at`, [id])
      const payments = await tx.query('SELECT id, amount, mode, reference, paid_at FROM settlement_payments WHERE settlement_id = $1 ORDER BY paid_at', [id])
      return { ...toCamel(s), remaining: s.net_due - s.amount_paid, items: toCamelRows(items.rows), payments: toCamelRows(payments.rows) }
    })
  }

  paySettlement(ctx: AuthContext, id: string, input: { amount: number; mode: 'CASH' | 'TRANSFER'; reference?: string }) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows: [s] } = await tx.query('SELECT * FROM client_settlements WHERE id = $1 FOR UPDATE', [id])
      if (!s) throw new NotFoundException('Règlement introuvable')
      const remaining = s.net_due - s.amount_paid
      if (input.amount > remaining) throw new BadRequestException(`Le paiement dépasse le reste dû (${remaining} millimes).`)
      const paid = s.amount_paid + input.amount
      const { rows: [pay] } = await tx.query(
        `INSERT INTO settlement_payments (company_id, settlement_id, amount, mode, reference, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [ctx.companyId, id, input.amount, input.mode, input.reference ?? null, ctx.userId])
      await tx.query('UPDATE client_settlements SET amount_paid = $1, status = $2 WHERE id = $3', [paid, paid >= s.net_due ? 'PAID' : 'PARTIAL', id])
      await tx.query(
        `INSERT INTO financial_ledger_entries (company_id, reference, kind, amount, description, entity, entity_id, author_id)
         VALUES ($1,$2,'CLIENT_PAYMENT',$3,$4,'settlement_payments',$5,$6)`,
        [ctx.companyId, `PAY-${stamp()}-${randomSuffix(5)}`, -input.amount, `Paiement boutique — ${s.reference}`, pay.id, ctx.userId])
      await audit(tx, ctx.companyId, ctx.userId, 'finance.settlement_payment', 'client_settlements', id, { amount: input.amount, mode: input.mode }, ctx.ip)
      return { id, amountPaid: paid, remaining: s.net_due - paid, status: paid >= s.net_due ? 'PAID' : 'PARTIAL' }
    })
  }

  // ------------------------------------------------------------------ journal
  ledger(ctx: AuthContext) {
    return this.db.query(ctx.companyId, `
      SELECT e.*, u.first_name || ' ' || COALESCE(u.last_name,'') AS author_name,
             EXISTS (SELECT 1 FROM financial_ledger_entries r WHERE r.reverses_entry_id = e.id) AS reversed
        FROM financial_ledger_entries e JOIN users u ON u.id = e.author_id ORDER BY e.created_at DESC LIMIT 300`)
  }

  /** Une écriture validée ne se modifie jamais : on la corrige par une contre-écriture. */
  reverse(ctx: AuthContext, id: string, reason: string) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows: [e] } = await tx.query('SELECT * FROM financial_ledger_entries WHERE id = $1', [id])
      if (!e) throw new NotFoundException('Écriture introuvable')
      if (e.kind === 'REVERSAL') throw new BadRequestException('Une contre-écriture ne peut pas être annulée.')
      const { rows: done } = await tx.query('SELECT 1 FROM financial_ledger_entries WHERE reverses_entry_id = $1', [id])
      if (done[0]) throw new BadRequestException('Cette écriture a déjà été contre-passée.')
      const { rows: [r] } = await tx.query(
        `INSERT INTO financial_ledger_entries (company_id, reference, kind, amount, description, entity, entity_id, reverses_entry_id, author_id)
         VALUES ($1,$2,'REVERSAL',$3,$4,$5,$6,$7,$8) RETURNING *`,
        [ctx.companyId, `REV-${e.reference}`.slice(0, 60), -e.amount, `Contre-écriture de ${e.reference} : ${reason}`, e.entity, e.entity_id, e.id, ctx.userId])
      await audit(tx, ctx.companyId, ctx.userId, 'finance.reversal', 'financial_ledger_entries', e.id, { reason }, ctx.ip)
      return toCamel(r)
    })
  }
}
