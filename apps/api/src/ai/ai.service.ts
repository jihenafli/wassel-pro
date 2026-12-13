import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import { z } from 'zod'
import { env } from '../config/env'
import { DbService } from '../common/database/db.service'
import type { AuthContext } from '../common/auth/auth.types'

const AddressResultSchema = z.object({
  governorate: z.string().nullish(), delegation: z.string().nullish(), street: z.string().nullish(),
  landmark: z.string().nullish(), phone: z.string().nullish(), confidence: z.number().min(0).max(1),
})

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const MIN_ZONE_HISTORY = 10

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name)
  constructor(private readonly db: DbService) {}

  /** Lecture d'adresse libre (français, arabe, darija écrite) → suggestion à confirmer. Jamais d'enregistrement automatique. */
  async parseAddress(address: string) {
    if (!env.LLM_API_KEY) return { configured: false, suggestion: null, message: 'Lecture automatique indisponible : aucune clé LLM_API_KEY configurée. Saisissez l’adresse manuellement.' }
    try {
      const res = await fetch(`${env.LLM_BASE_URL}/chat/completions`, {
        method: 'POST', signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.LLM_API_KEY}` },
        body: JSON.stringify({
          model: env.LLM_MODEL, temperature: 0, response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'Tu extrais une adresse tunisienne (français, arabe ou darija écrite, avec fautes possibles). Réponds uniquement en JSON : {"governorate","delegation","street","landmark","phone","confidence"} ; confidence entre 0 et 1 ; null si inconnu. N’invente rien.' },
            { role: 'user', content: address },
          ],
        }),
      })
      if (!res.ok) throw new Error(`LLM HTTP ${res.status}`)
      const data: any = await res.json()
      const raw = String(data.choices?.[0]?.message?.content ?? '{}').replace(/```json|```/g, '').trim()
      const parsed = AddressResultSchema.safeParse(JSON.parse(raw))
      if (!parsed.success) return { configured: true, suggestion: null, message: 'La réponse du modèle est invalide. Saisissez l’adresse manuellement.' }

      // Validation contre la liste officielle stockée en base.
      const rows = await this.db.system<{ governorate: string; delegation: string | null }>(
        'SELECT g.name AS governorate, d.name AS delegation FROM governorates g LEFT JOIN delegations d ON d.governorate_id = g.id')
      const gov = rows.find((r) => parsed.data.governorate && norm(r.governorate) === norm(parsed.data.governorate))?.governorate ?? null
      const del = gov && parsed.data.delegation
        ? rows.find((r) => r.governorate === gov && r.delegation && norm(r.delegation) === norm(parsed.data.delegation!))?.delegation ?? null : null
      const confidence = Math.min(parsed.data.confidence, gov ? 1 : 0.3)
      return {
        configured: true, autoSave: false,
        suggestion: { governorate: gov, delegation: del, street: parsed.data.street ?? null, landmark: parsed.data.landmark ?? null, phone: parsed.data.phone ?? null, confidence },
        officialMatch: { governorate: !!gov, delegation: !!del },
        message: confidence >= 0.7 ? 'Adresse détectée. Vérifiez puis confirmez.' : 'Confiance faible : vérifiez attentivement chaque champ avant de confirmer.',
      }
    } catch (error) {
      this.logger.warn(`parseAddress : ${(error as Error).message}`)
      return { configured: true, suggestion: null, message: 'L’analyse automatique a échoué. Saisissez l’adresse manuellement.' }
    }
  }

  /** Score de risque d'échec — règles simples et explicables. Sans historique réel suffisant : « données insuffisantes ». */
  async riskScore(ctx: AuthContext, shipmentId: string) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows: [s] } = await tx.query('SELECT * FROM shipments WHERE id = $1 AND deleted = false', [shipmentId])
      if (!s) throw new NotFoundException('Colis introuvable')
      const { rows: [zone] } = await tx.query(
        `SELECT count(*) FILTER (WHERE status IN ('DELIVERED','DELIVERY_FAILED')) AS resolved,
                count(*) FILTER (WHERE status = 'DELIVERY_FAILED') AS failed
           FROM shipments WHERE governorate = $1 AND deleted = false AND created_at > now() - interval '180 days'`, [s.governorate])
      const { rows: [att] } = await tx.query('SELECT count(*) AS failures FROM delivery_attempts WHERE shipment_id = $1 AND success = false', [shipmentId])

      const reasons: string[] = []
      let score = 0
      if (att.failures > 0) { score += Math.min(att.failures, 2) * 25; reasons.push(`${att.failures} tentative(s) échouée(s) sur ce colis`) }
      if (!s.recipient_phone2) { score += 10; reasons.push('Pas de téléphone secondaire') }
      if (s.cod_amount > 0) { score += 15; reasons.push('Paiement à la livraison (COD)') }
      const failureRate = zone.resolved ? zone.failed / zone.resolved : null
      if (zone.resolved >= MIN_ZONE_HISTORY && failureRate !== null) {
        if (failureRate >= 0.3) { score += 30; reasons.push(`Zone à fort taux d’échec (${Math.round(failureRate * 100)} %)`) }
        else if (failureRate >= 0.15) { score += 15; reasons.push(`Zone à taux d’échec modéré (${Math.round(failureRate * 100)} %)`) }
      }
      const zoneHistory = { resolved: zone.resolved, failureRate }
      if (zone.resolved < MIN_ZONE_HISTORY) {
        return { shipmentId, level: 'INSUFFICIENT', score: null, reasons, zoneHistory, message: `Données insuffisantes : ${zone.resolved}/${MIN_ZONE_HISTORY} livraisons clôturées dans cette zone.` }
      }
      return { shipmentId, level: score >= 55 ? 'HIGH' : score >= 30 ? 'MEDIUM' : 'LOW', score, reasons, zoneHistory }
    })
  }
}
