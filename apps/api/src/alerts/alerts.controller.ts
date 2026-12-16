import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { AlertAckSchema } from '@wassel/shared'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { zod } from '../common/http/zod.pipe'
import { AlertsService } from './alerts.service'

@ApiTags('Alertes')
@Controller('alerts')
export class AlertsController {
  constructor(private readonly service: AlertsService) {}

  @Get() @RequirePermissions('alerts.read')
  list(@Auth() ctx: AuthContext, @Query('all') all?: string) { return this.service.list(ctx, all === '1') }

  @Get('summary') @RequirePermissions('alerts.read')
  summary(@Auth() ctx: AuthContext) { return this.service.summary(ctx) }

  @Post('ack') @HttpCode(200) @RequirePermissions('alerts.read')
  ack(@Auth() ctx: AuthContext, @Body(zod(AlertAckSchema)) body: ReturnType<typeof AlertAckSchema.parse>) { return this.service.acknowledge(ctx, body.key) }
}
