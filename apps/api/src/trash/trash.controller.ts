import { BadRequestException, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { DbService } from '../common/database/db.service'
import { audit } from '../common/util/audit'

const ENTITIES = {
  shipments: { label: "t.tracking_number || ' — ' || t.recipient_name", perm: 'shipments.delete' },
  clients: { label: 't.name', perm: 'clients.manage' },
  drivers: { label: "t.first_name || ' ' || t.last_name", perm: 'drivers.manage' },
} as const
type Entity = keyof typeof ENTITIES

/** Corbeille : consultation et restauration des éléments supprimés logiquement. La suppression physique n'existe pas dans l'API. */
@ApiTags('Corbeille')
@Controller('trash')
export class TrashController {
  constructor(private readonly db: DbService) {}

  @Get() @RequirePermissions('shipments.delete')
  async list(@Auth() ctx: AuthContext) {
    const parts = (Object.keys(ENTITIES) as Entity[]).map((e) =>
      `SELECT '${e}' AS entity, t.id, ${ENTITIES[e].label} AS label, t.deleted_at, u.first_name || ' ' || COALESCE(u.last_name,'') AS deleted_by_name
         FROM ${e} t LEFT JOIN users u ON u.id = t.deleted_by WHERE t.deleted = true`)
    return this.db.query(ctx.companyId, `${parts.join(' UNION ALL ')} ORDER BY deleted_at DESC LIMIT 300`)
  }

  @Post(':entity/:id/restore') @RequirePermissions('shipments.delete')
  async restore(@Auth() ctx: AuthContext, @Param('entity') entity: string, @Param('id', ParseUUIDPipe) id: string) {
    if (!(entity in ENTITIES)) throw new BadRequestException('Type inconnu')
    return this.db.tenant(ctx.companyId, async (tx) => {
      // Vérification de conflit avant restauration (ex. numéro de suivi déjà réutilisé).
      const { rows } = await tx.query(`UPDATE ${entity} SET deleted = false, deleted_at = NULL, deleted_by = NULL WHERE id = $1 AND deleted = true RETURNING id`, [id])
      if (!rows[0]) throw new NotFoundException('Élément introuvable dans la corbeille')
      await audit(tx, ctx.companyId, ctx.userId, `${entity}.restored`, entity, id, undefined, ctx.ip)
      return { id, restored: true }
    })
  }
}
