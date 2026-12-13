import { Body, Controller, Get, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { CreateDriverSchema } from '@wassel/shared'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { zod } from '../common/http/zod.pipe'
import { DriversService } from './drivers.service'

@ApiTags('Livreurs')
@Controller('drivers')
export class DriversController {
  constructor(private readonly service: DriversService) {}

  @Get() @RequirePermissions('drivers.read')
  list(@Auth() ctx: AuthContext) { return this.service.list(ctx) }

  @Get('me/summary') @RequirePermissions('shipments.read')
  mySummary(@Auth() ctx: AuthContext) { return this.service.mySummary(ctx) }

  @Post() @RequirePermissions('drivers.manage')
  create(@Auth() ctx: AuthContext, @Body(zod(CreateDriverSchema)) body: ReturnType<typeof CreateDriverSchema.parse>) {
    return this.service.create(ctx, body)
  }
}
