import type { Tx } from '../database/db.service'

/** Journal d'audit des actions sensibles. Appelé dans la même transaction que l'action. */
export async function audit(
  tx: Tx,
  companyId: string,
  actorId: string | null,
  action: string,
  entity: string,
  entityId: string | null,
  metadata?: Record<string, unknown>,
  ip?: string,
) {
  await tx.query(
    `INSERT INTO audit_logs (company_id, actor_id, action, entity, entity_id, metadata, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [companyId, actorId, action, entity, entityId, metadata ? JSON.stringify(metadata) : null, ip ?? null],
  )
}
