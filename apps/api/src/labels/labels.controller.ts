import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Res, StreamableFile } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'
import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'
import { z } from 'zod'
import { calculateCOD, formatDT } from '@wassel/shared'
import { env } from '../config/env'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import { AuthContext, isClientRole } from '../common/auth/auth.types'
import { DbService } from '../common/database/db.service'
import { zod } from '../common/http/zod.pipe'

const Ids = z.object({ ids: z.array(z.string().uuid()).min(1).max(100) })

@ApiTags('Étiquettes')
@Controller('labels')
export class LabelsController {
  constructor(private readonly db: DbService) {}

  private async render(ctx: AuthContext, ids: string[]): Promise<Buffer> {
    const params: any[] = [ids]; let extra = ''
    if (isClientRole(ctx)) { params.push(ctx.clientId); extra = ' AND s.client_id = $2' }
    const rows = await this.db.query<any>(ctx.companyId,
      `SELECT s.*, c.name AS client_name FROM shipments s LEFT JOIN clients c ON c.id = s.client_id
        WHERE s.id = ANY($1::uuid[]) AND s.deleted = false${extra}`, params)
    if (!rows.length) throw new NotFoundException('Colis introuvable')
    return new Promise(async (resolve, reject) => {
      try {
        const doc = new PDFDocument({ size: [297.6, 419.5], margin: 18, autoFirstPage: false }) // A6
        const chunks: Buffer[] = []
        doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject)
        for (const s of rows) {
          doc.addPage()
          const qr = await QRCode.toBuffer(`${env.APP_URL}/tracking?t=${s.trackingNumber}`, { margin: 1, width: 220 })
          const cod = calculateCOD({ codAmount: s.codAmount, deliveryFee: s.deliveryFee, feePayer: s.feePayer })
          doc.rect(0, 0, 297.6, 46).fill(ctx.company.primaryColor)
          doc.fillColor('#fff').fontSize(14).text(ctx.company.name, 18, 16, { width: 262 })
          doc.fillColor('#111827').fontSize(8).text('N° DE SUIVI', 18, 58)
          doc.fontSize(15).font('Courier-Bold').text(s.trackingNumber, 18, 68).font('Helvetica')
          doc.image(qr, 190, 54, { width: 90 })
          doc.moveTo(18, 150).lineTo(280, 150).strokeColor('#d1d5db').stroke()
          doc.fontSize(8).fillColor('#6b7280').text('DESTINATAIRE', 18, 158)
          doc.fontSize(13).fillColor('#111827').text(s.recipientName, 18, 169, { width: 262 })
          doc.fontSize(11).text(s.recipientPhone + (s.recipientPhone2 ? `  /  ${s.recipientPhone2}` : ''), 18, doc.y + 2)
          doc.fontSize(10).text(`${s.address}`, 18, doc.y + 6, { width: 262 })
          doc.text(`${[s.delegation, s.governorate].filter(Boolean).join(', ')}`, 18, doc.y + 2, { width: 262 })
          doc.rect(18, 335, 262, 62).lineWidth(1.5).strokeColor(ctx.company.primaryColor).stroke()
          doc.fontSize(8).fillColor('#6b7280').text('MONTANT À ENCAISSER', 26, 343)
          doc.fontSize(20).fillColor('#111827').text(cod.amountCollected > 0 ? formatDT(cod.amountCollected) : 'Payé', 26, 357)
          if (s.clientName) doc.fontSize(8).fillColor('#6b7280').text(`Expéditeur : ${s.clientName}`, 150, 343, { width: 124, align: 'right' })
        }
        doc.end()
      } catch (e) { reject(e) }
    })
  }

  @Get('shipments/:id.pdf') @RequirePermissions('shipments.read')
  async one(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="etiquette.pdf"` })
    return new StreamableFile(await this.render(ctx, [id]))
  }

  @Post('shipments/pdf') @RequirePermissions('shipments.read')
  async many(@Auth() ctx: AuthContext, @Body(zod(Ids)) body: z.infer<typeof Ids>, @Res({ passthrough: true }) res: Response) {
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="etiquettes.pdf"` })
    return new StreamableFile(await this.render(ctx, body.ids))
  }
}
