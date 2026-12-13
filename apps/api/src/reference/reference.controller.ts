import { Controller, Get } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Public } from '../common/auth/decorators'
import { DbService } from '../common/database/db.service'

@ApiTags('Référentiels')
@Controller('reference')
export class ReferenceController {
  constructor(private readonly db: DbService) {}

  /** Liste officielle des gouvernorats et délégations (commune à toutes les sociétés). */
  @Public()
  @Get('governorates')
  async governorates() {
    const rows = await this.db.system<{ name: string; delegations: string[] }>(
      `SELECT g.name, COALESCE(array_agg(d.name ORDER BY d.name) FILTER (WHERE d.name IS NOT NULL), '{}') AS delegations
         FROM governorates g LEFT JOIN delegations d ON d.governorate_id = g.id GROUP BY g.id ORDER BY g.code`)
    return rows
  }
}
