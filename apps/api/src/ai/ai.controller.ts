import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { ParseAddressSchema } from '@wassel/shared'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { zod } from '../common/http/zod.pipe'
import { AiService } from './ai.service'

@ApiTags('IA')
@Controller('ai')
export class AiController {
  constructor(private readonly service: AiService) {}

  @Post('parse-address') @RequirePermissions('shipments.create')
  parse(@Body(zod(ParseAddressSchema)) body: ReturnType<typeof ParseAddressSchema.parse>) { return this.service.parseAddress(body.address) }

  @Get('risk-score/:shipmentId') @RequirePermissions('shipments.assign')
  risk(@Auth() ctx: AuthContext, @Param('shipmentId', ParseUUIDPipe) id: string) { return this.service.riskScore(ctx, id) }
}
