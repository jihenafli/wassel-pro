import { Injectable } from '@nestjs/common'
import PDFDocument from 'pdfkit'
import { formatDT } from '@wassel/shared'
import type { AuthContext } from '../common/auth/auth.types'

/** Relevé PDF d'un règlement boutique, aux couleurs de la société. Document de gestion, pas une pièce comptable certifiée. */
@Injectable()
export class StatementService {
  render(ctx: AuthContext, s: any): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 48 })
      const chunks: Buffer[] = []
      doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject)
      const primary = ctx.company.primaryColor, accent = ctx.company.secondaryColor
      doc.rect(0, 0, doc.page.width, 90).fill(primary)
      doc.fillColor('#ffffff').fontSize(20).text(ctx.company.name, 48, 30)
      doc.fontSize(10).fillColor(accent).text('Relevé de règlement', 48, 58)
      doc.fillColor('#111827').fontSize(11)
      doc.text(`Référence : ${s.reference}`, 48, 112).text(`Boutique : ${s.clientName}`).text(`Date : ${new Date(s.createdAt).toLocaleDateString('fr-TN')}`)
      doc.moveDown()
      const y0 = doc.y + 6
      doc.fontSize(9).fillColor('#6b7280').text('COLIS', 48, y0).text('DESTINATAIRE', 190, y0).text('MONTANT NET', 440, y0, { width: 100, align: 'right' })
      let y = y0 + 18
      doc.fontSize(10).fillColor('#111827')
      for (const it of s.items) {
        if (y > 740) { doc.addPage(); y = 60 }
        doc.text(it.trackingNumber, 48, y).text(it.recipientName ?? '', 190, y, { width: 230 }).text(formatDT(it.amount), 440, y, { width: 100, align: 'right' })
        y += 18
      }
      y += 10
      doc.moveTo(48, y).lineTo(547, y).strokeColor('#d1d5db').stroke(); y += 10
      doc.fontSize(11)
        .text('Net dû', 340, y, { width: 100 }).text(formatDT(s.netDue), 440, y, { width: 100, align: 'right' })
        .text('Déjà payé', 340, y + 18, { width: 100 }).text(formatDT(s.amountPaid), 440, y + 18, { width: 100, align: 'right' })
      doc.fontSize(12).fillColor(primary).text('Reste à payer', 340, y + 40, { width: 100 }).text(formatDT(s.remaining), 440, y + 40, { width: 100, align: 'right' })
      doc.fontSize(8).fillColor('#9ca3af').text('Document de gestion — ne constitue pas une pièce comptable légale certifiée.', 48, 790, { align: 'center', width: 500 })
      doc.end()
    })
  }
}
