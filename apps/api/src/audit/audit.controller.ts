import { Controller, Get, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { DbService } from '../common/database/db.service'
import { clampPage } from '../common/util/helpers'

@ApiTags('Audit')
@Controller('audit')
export class AuditController {
  constructor(private readonly db: DbService) {}

  @Get() @RequirePermissions('audit.read')
  list(@Auth() ctx: AuthContext, @Query('page') page?: string, @Query('action') action?: string) {
    const { pageSize, offset } = clampPage(page, 50)
    const params: any[] = []; let where = 'true'
    if (action) { params.push(`${action}%`); where = `a.action LIKE $1` }
    return this.db.query(ctx.companyId, `
      SELECT a.id, a.action, a.entity, a.entity_id, a.metadata, a.ip_address, a.created_at, u.first_name || ' ' || COALESCE(u.last_name,'') AS actor_name
        FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id WHERE ${where} ORDER BY a.created_at DESC LIMIT ${pageSize} OFFSET ${offset}`, params)
  }
}
