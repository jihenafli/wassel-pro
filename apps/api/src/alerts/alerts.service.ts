import { Injectable, Logger } from '@nestjs/common'
import { formatDT, type AlertItem } from '@wassel/shared'
import { env } from '../config/env'
import { DbService, toCamel, toCamelRows } from '../common/database/db.service'
import type { AuthContext } from '../common/auth/auth.types'
import { audit } from '../common/util/audit'

const ACTIVE = `('CREATED','PICKED_UP','AT_WAREHOUSE','OUT_FOR_DELIVERY','DELIVERY_FAILED')`
const SEVERITY_ORDER = { critical: 0, warning: 1, info: 2 } as const
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
const ago = (d: Date) => { const m = Math.round((Date.now() - d.getTime()) / 60000); return m < 60 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} jours` }

/**
 * Contrôle du site : règles explicables, évaluées à la demande sur les données réelles.
 * Chaque alerte dit pourquoi elle existe (aucun score opaque). Les alertes « traitées » sont masquées pour la journée et tracées.
 */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name)
  constructor(private readonly db: DbService) {}

  async list(ctx: AuthContext, includeAcknowledged = false): Promise<{ alerts: AlertItem[]; checkedAt: string; idleHour: number }> {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const { rows: [t] } = await tx.query(`SELECT extract(hour FROM (now() AT TIME ZONE 'Africa/Tunis'))::int AS hour,
        (now() AT TIME ZONE 'Africa/Tunis')::date::text AS today, to_char(now() AT TIME ZONE 'Africa/Tunis', 'HH24:MI') AS hhmm,
        COALESCE((SELECT idle_alert_hour FROM company_settings LIMIT 1), 13) AS idle_hour`)
      const hour: number = t.hour, idleHour: number = t.idle_hour, today: string = t.today
      const alerts: AlertItem[] = []

      // ---- livreurs : activité du jour
      const { rows: drivers } = await tx.query(`
        SELECT d.id, d.first_name || ' ' || d.last_name AS name,
          (SELECT count(*) FROM driver_plan_items p WHERE p.driver_id = d.id AND p.plan_date = $1::date AND p.removed_at IS NULL) AS planned,
          (SELECT count(*) FROM shipments s WHERE s.assigned_driver_id = d.id AND s.deleted = false AND s.status IN ${ACTIVE}) AS active,
          (SELECT count(*) FROM shipment_events e WHERE e.driver_id = d.id AND e.new_status = 'DELIVERED' AND (e.created_at AT TIME ZONE 'Africa/Tunis')::date = $1::date) AS delivered_today,
          (SELECT count(*) FROM shipment_events e WHERE e.driver_id = d.id AND e.new_status = 'DELIVERY_FAILED' AND (e.created_at AT TIME ZONE 'Africa/Tunis')::date = $1::date) AS failed_today,
          (SELECT sh.started_at FROM driver_shifts sh WHERE sh.driver_id = d.id AND sh.ended_at IS NULL AND sh.started_at > now() - interval '16 hours' ORDER BY sh.started_at DESC LIMIT 1) AS on_duty_since,
          (SELECT count(*) FROM driver_shifts sh WHERE sh.driver_id = d.id AND (sh.started_at AT TIME ZONE 'Africa/Tunis')::date = $1::date) AS shifts_today,
          (SELECT max(l.recorded_at) FROM driver_locations l WHERE l.driver_id = d.id) AS last_seen
          FROM drivers d WHERE d.deleted = false AND d.is_active = true`, [today])

      for (const d of drivers) {
        let idle = false
        if (hour >= idleHour && d.delivered_today === 0 && (d.planned > 0 || d.active > 0)) {
          idle = true
          const duty = d.on_duty_since ? `En service depuis ${ago(d.on_duty_since)}.` : "N'a pas démarré son service aujourd'hui."
          alerts.push({ key: `driver-idle:${d.id}`, type: 'DRIVER_IDLE', severity: 'critical', driverId: d.id, count: d.active,
            title: `${d.name} : aucune livraison à ${t.hhmm}`,
            message: `${d.name} n'a livré aucun colis alors qu'il en a ${d.active} à livrer${d.planned ? ` (${d.planned} planifiés aujourd'hui)` : ''}${d.failed_today ? ` et ${plural(d.failed_today, 'échec', 'échecs')} aujourd'hui` : ''}. ${duty} Contactez-le ou réaffectez ses colis.` })
        }
        if (!idle && hour >= Math.max(8, idleHour - 4) && hour < idleHour && d.planned > 0 && d.shifts_today === 0) {
          alerts.push({ key: `driver-not-started:${d.id}`, type: 'DRIVER_NOT_STARTED', severity: 'warning', driverId: d.id, count: d.planned,
            title: `${d.name} n'a pas démarré son service`, message: `${plural(d.planned, 'colis planifié', 'colis planifiés')} aujourd'hui, mais ${d.name} n'a pas encore passé « En service » (il est ${t.hhmm}).` })
        }
        if (d.on_duty_since && Date.now() - new Date(d.on_duty_since).getTime() > 30 * 60_000 && (!d.last_seen || Date.now() - new Date(d.last_seen).getTime() > 30 * 60_000)) {
          alerts.push({ key: `gps-silent:${d.id}`, type: 'GPS_SILENT', severity: 'warning', driverId: d.id,
            title: `${d.name} : GPS silencieux`, message: `En service mais aucune position reçue ${d.last_seen ? `depuis ${ago(new Date(d.last_seen))}` : 'depuis le début du service'} (application fermée, téléphone éteint ou localisation refusée).` })
        }
        if (!idle && hour >= 8 && d.active > 0 && d.planned === 0 && d.shifts_today === 0) {
          alerts.push({ key: `no-plan:${d.id}`, type: 'NO_PLAN', severity: 'info', driverId: d.id, count: d.active,
            title: `${d.name} : pas de planning aujourd'hui`, message: `${plural(d.active, 'colis affecté', 'colis affectés')} mais rien de planifié pour aujourd'hui.` })
        }
      }

      // ---- colis en difficulté
      const { rows: [un] } = await tx.query(`SELECT count(*) AS n, min(created_at) AS oldest FROM shipments WHERE deleted = false AND status = 'CREATED' AND assigned_driver_id IS NULL AND created_at < now() - interval '12 hours'`)
      if (un.n > 0) alerts.push({ key: 'unassigned-old', type: 'UNASSIGNED_OLD', severity: 'warning', count: un.n, since: un.oldest,
        title: `${plural(un.n, 'colis non affecté', 'colis non affectés')} depuis plus de 12 h`, message: `Le plus ancien attend depuis ${ago(new Date(un.oldest))}. Affectez-les à un livreur.` })

      const { rows: stuck } = await tx.query(`
        SELECT s.tracking_number, (SELECT max(e.created_at) FROM shipment_events e WHERE e.shipment_id = s.id) AS last_event
          FROM shipments s WHERE s.deleted = false AND s.status = 'OUT_FOR_DELIVERY'
           AND (SELECT max(e.created_at) FROM shipment_events e WHERE e.shipment_id = s.id) < now() - interval '24 hours' ORDER BY 2 LIMIT 20`)
      if (stuck.length) alerts.push({ key: 'stuck-out', type: 'STUCK_OUT_FOR_DELIVERY', severity: 'warning', count: stuck.length,
        title: `${plural(stuck.length, 'colis bloqué', 'colis bloqués')} « en livraison » depuis plus de 24 h`, message: `Par exemple : ${stuck.slice(0, 3).map((x) => x.tracking_number).join(', ')}. Vérifiez auprès du livreur.` })

      const { rows: repeated } = await tx.query(`
        SELECT s.tracking_number, count(*) AS n FROM shipments s JOIN delivery_attempts a ON a.shipment_id = s.id AND a.success = false
         WHERE s.deleted = false AND s.status IN ('DELIVERY_FAILED','OUT_FOR_DELIVERY','AT_WAREHOUSE','PICKED_UP') GROUP BY s.id HAVING count(*) >= 2 ORDER BY 2 DESC LIMIT 20`)
      if (repeated.length) alerts.push({ key: 'repeated-failures', type: 'REPEATED_FAILURES', severity: 'warning', count: repeated.length,
        title: `${plural(repeated.length, 'colis', 'colis')} avec 2 échecs ou plus`, message: `${repeated.slice(0, 3).map((x) => `${x.tracking_number} (${x.n} échecs)`).join(', ')}. Appelez le destinataire avant une nouvelle tentative, ou organisez le retour.` })

      // ---- argent
      const { rows: cash } = await tx.query(`
        SELECT d.id, d.first_name || ' ' || d.last_name AS name, sum(t.amount_collected) AS amount, min(t.collected_at) AS oldest
          FROM cod_transactions t JOIN drivers d ON d.id = t.driver_id WHERE t.status = 'COLLECTED' AND t.collected_at < now() - interval '24 hours' GROUP BY d.id`)
      for (const c of cash) {
        const old = Date.now() - new Date(c.oldest).getTime() > 48 * 3_600_000
        alerts.push({ key: `cash-held:${c.id}`, type: 'CASH_NOT_REMITTED', severity: old ? 'critical' : 'warning', driverId: c.id, since: c.oldest,
          title: `${c.name} détient ${formatDT(Number(c.amount))} non remis`, message: `Le plus ancien encaissement date d'il y a ${ago(new Date(c.oldest))}. Planifiez la remise de caisse.` })
      }

      // ---- zones et sécurité
      const { rows: zones } = await tx.query(`
        SELECT governorate, count(*) FILTER (WHERE status IN ('DELIVERED','DELIVERY_FAILED')) AS resolved, count(*) FILTER (WHERE status = 'DELIVERY_FAILED') AS failed
          FROM shipments WHERE deleted = false AND created_at > now() - interval '30 days' GROUP BY governorate`)
      for (const z of zones.filter((x) => x.resolved >= 10 && x.failed / x.resolved >= 0.3)) {
        alerts.push({ key: `zone-risk:${z.governorate}`, type: 'ZONE_FAILURE_RATE', severity: 'info', count: z.failed,
          title: `${z.governorate} : ${Math.round((z.failed / z.resolved) * 100)} % d'échecs sur 30 jours`, message: `${z.failed} échecs sur ${z.resolved} livraisons clôturées. Confirmez les rendez-vous par téléphone pour cette zone.` })
      }
      const { rows: [lf] } = await tx.query(`SELECT count(*) AS n FROM login_attempts la WHERE la.success = false AND la.attempted_at > now() - interval '1 hour' AND lower(la.email) IN (SELECT lower(email) FROM users)`)
      if (lf.n >= 10) alerts.push({ key: 'login-failures', type: 'LOGIN_FAILURES', severity: 'warning', count: lf.n,
        title: `${lf.n} échecs de connexion en 1 heure`, message: `Tentatives répétées sur des comptes de votre société : possible tentative d'intrusion. Vérifiez le journal d'audit.` })
      const { rows: [pend] } = await tx.query(`SELECT count(*) AS n FROM users WHERE approval_status = 'PENDING' AND deleted = false`)
      if (pend.n > 0) alerts.push({ key: 'pending-registrations', type: 'PENDING_REGISTRATIONS', severity: 'info', count: pend.n,
        title: `${plural(pend.n, "demande d'inscription", "demandes d'inscription")} à valider`, message: 'Des livreurs ou boutiques attendent votre validation (page Utilisateurs).' })

      let result = alerts
      if (!includeAcknowledged) {
        const { rows: acked } = await tx.query('SELECT alert_key FROM alert_acknowledgements WHERE day = $1::date', [today])
        const set = new Set(acked.map((a) => a.alert_key))
        result = alerts.filter((a) => !set.has(a.key))
      }
      result.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
      return { alerts: result, checkedAt: new Date().toISOString(), idleHour }
    })
  }

  acknowledge(ctx: AuthContext, key: string) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      await tx.query(`INSERT INTO alert_acknowledgements (company_id, alert_key, day, acknowledged_by) VALUES ($1, $2, (now() AT TIME ZONE 'Africa/Tunis')::date, $3) ON CONFLICT DO NOTHING`, [ctx.companyId, key, ctx.userId])
      await audit(tx, ctx.companyId, ctx.userId, 'alert.acknowledged', 'alerts', null, { key }, ctx.ip)
      return { key, acknowledged: true }
    })
  }

  /** Synthèse en langage naturel, uniquement si un LLM est configuré. Elle ne peut citer que les alertes calculées ci-dessus. */
  async summary(ctx: AuthContext) {
    if (!env.LLM_API_KEY) return { configured: false, summary: null }
    const { alerts } = await this.list(ctx)
    if (!alerts.length) return { configured: true, summary: 'Aucune alerte en cours : tout est normal pour le moment.' }
    try {
      const res = await fetch(`${env.LLM_BASE_URL}/chat/completions`, {
        method: 'POST', signal: AbortSignal.timeout(12_000), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.LLM_API_KEY}` },
        body: JSON.stringify({ model: env.LLM_MODEL, temperature: 0.2, messages: [
          { role: 'system', content: "Tu aides le dispatcher d'une société de livraison. Résume en français, en 3 phrases maximum, les alertes JSON fournies et propose l'action prioritaire. N'invente aucun fait, aucun nom, aucun chiffre qui ne soit dans les alertes." },
          { role: 'user', content: JSON.stringify(alerts.map((a) => ({ gravite: a.severity, titre: a.title, detail: a.message }))) }] }),
      })
      if (!res.ok) throw new Error(`LLM HTTP ${res.status}`)
      const data: any = await res.json()
      return { configured: true, summary: String(data.choices?.[0]?.message?.content ?? '').trim() || null }
    } catch (error) {
      this.logger.warn(`summary : ${(error as Error).message}`)
      return { configured: true, summary: null }
    }
  }
}
