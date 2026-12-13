import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { CreateClientSchema } from '@wassel/shared'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { zod } from '../common/http/zod.pipe'
import { ClientsService } from './clients.service'

@ApiTags('Boutiques')
@Controller('clients')
export class ClientsController {
  constructor(private readonly service: ClientsService) {}

  @Get() @RequirePermissions('clients.read')
  list(@Auth() ctx: AuthContext, @Query('search') search?: string) { return this.service.list(ctx, search) }

  @Get(':id') @RequirePermissions('clients.read')
  get(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.service.get(ctx, id) }

  @Post() @RequirePermissions('clients.manage')
  create(@Auth() ctx: AuthContext, @Body(zod(CreateClientSchema)) body: ReturnType<typeof CreateClientSchema.parse>) {
    return this.service.create(ctx, body)
  }
}
