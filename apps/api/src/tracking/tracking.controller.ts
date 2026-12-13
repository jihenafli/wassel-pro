import { BadRequestException, Controller, Get, NotFoundException, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Public } from '../common/auth/decorators'
import { DbService } from '../common/database/db.service'

/** Suivi public sans authentification. Limité par IP (voir main.ts). Aucune donnée sensible n'est renvoyée. */
@ApiTags('Suivi public')
@Controller('tracking')
export class TrackingController {
  constructor(private readonly db: DbService) {}

  @Public()
  @Get()
  async lookup(@Query('trackingNumber') trackingNumber?: string) {
    const value = (trackingNumber ?? '').trim()
    if (!/^[A-Za-z0-9-]{6,40}$/.test(value)) throw new BadRequestException('Numéro de suivi invalide.')
    const [row] = await this.db.system<{ t: any }>('SELECT public_track($1) AS t', [value])
    if (!row?.t) throw new NotFoundException('Aucun colis ne correspond à ce numéro.')
    return row.t
  }
}
