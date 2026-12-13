import { BadRequestException, Injectable } from '@nestjs/common'
import { parse } from 'csv-parse/sync'
import { CreateShipmentSchema, parseDTToMillimes } from '@wassel/shared'
import { DbService } from '../common/database/db.service'
import { AuthContext, isClientRole } from '../common/auth/auth.types'
import { audit } from '../common/util/audit'
import { ShipmentsService } from '../shipments/shipments.service'

const MAX_ROWS = 1000

/** Colonnes attendues : recipient_name, recipient_phone, recipient_phone2, governorate, delegation, address, description,
 *  cod_amount (DT), delivery_fee (DT), fee_payer (SENDER|RECIPIENT), instructions, client (nom de la boutique, optionnel). */
@Injectable()
export class ImportService {
  constructor(private readonly db: DbService, private readonly shipments: ShipmentsService) {}

  private async analyse(ctx: AuthContext, buffer: Buffer) {
    let records: Record<string, string>[]
    try {
      records = parse(buffer.toString('utf8'), { columns: (h: string[]) => h.map((x) => x.trim().toLowerCase()), skip_empty_lines: true, trim: true, bom: true, delimiter: [',', ';'] })
    } catch (e) { throw new BadRequestException(`Fichier CSV illisible : ${(e as Error).message}`) }
    if (!records.length) throw new BadRequestException('Le fichier ne contient aucune ligne.')
    if (records.length > MAX_ROWS) throw new BadRequestException(`Maximum ${MAX_ROWS} lignes par import.`)

    const clients = await this.db.query<{ id: string; name: string }>(ctx.companyId, 'SELECT id, name FROM clients WHERE deleted = false')
    const byName = new Map(clients.map((c) => [c.name.trim().toLowerCase(), c.id]))
    const valid: any[] = []; const rejected: { line: number; errors: string[] }[] = []

    records.forEach((row, i) => {
      const errors: string[] = []
      const cod = parseDTToMillimes(row.cod_amount ?? '0'); const fee = row.delivery_fee ? parseDTToMillimes(row.delivery_fee) : undefined
      if (cod === null) errors.push('cod_amount invalide'); if (fee === null) errors.push('delivery_fee invalide')
      let clientId: string | undefined
      if (row.client && !isClientRole(ctx)) {
        clientId = byName.get(row.client.trim().toLowerCase())
        if (!clientId) errors.push(`boutique inconnue : ${row.client}`)
      }
      const parsed = CreateShipmentSchema.safeParse({
        clientId, recipientName: row.recipient_name, recipientPhone: row.recipient_phone, recipientPhone2: row.recipient_phone2 || undefined,
        governorate: row.governorate, delegation: row.delegation || undefined, address: row.address, description: row.description || undefined,
        codAmount: cod ?? 0, deliveryFee: fee ?? undefined, feePayer: (row.fee_payer || 'RECIPIENT').toUpperCase(), instructions: row.instructions || undefined,
      })
      if (!parsed.success) errors.push(...parsed.error.issues.map((x) => `${x.path.join('.')} : ${x.message}`))
      if (errors.length) rejected.push({ line: i + 2, errors }); else if (parsed.success) valid.push(parsed.data)
    })
    return { total: records.length, valid, rejected }
  }

  async preview(ctx: AuthContext, buffer: Buffer) {
    const r = await this.analyse(ctx, buffer)
    return { total: r.total, validCount: r.valid.length, rejected: r.rejected, sample: r.valid.slice(0, 5) }
  }

  async commit(ctx: AuthContext, buffer: Buffer, fileName: string) {
    const r = await this.analyse(ctx, buffer)
    return this.db.tenant(ctx.companyId, async (tx) => {
      for (const input of r.valid) await this.shipments.createInTx(tx, ctx, input)
      await tx.query(
        `INSERT INTO import_batches (company_id, file_name, total_rows, success_rows, rejected_rows, report, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [ctx.companyId, fileName, r.total, r.valid.length, r.rejected.length, JSON.stringify(r.rejected), ctx.userId])
      await audit(tx, ctx.companyId, ctx.userId, 'shipment.imported', 'import_batches', null, { created: r.valid.length, rejected: r.rejected.length }, ctx.ip)
      return { total: r.total, created: r.valid.length, rejected: r.rejected }
    })
  }
}
