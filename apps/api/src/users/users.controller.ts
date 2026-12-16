import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { CreateUserSchema } from '@wassel/shared'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { zod } from '../common/http/zod.pipe'
import { UsersService } from './users.service'

@ApiTags('Utilisateurs')
@Controller('users')
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @Get('pending') @RequirePermissions('users.manage')
  pending(@Auth() ctx: AuthContext) { return this.service.pending(ctx) }

  @Post(':id/approve') @RequirePermissions('users.manage')
  approve(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.service.decide(ctx, id, true) }

  @Post(':id/reject') @RequirePermissions('users.manage')
  reject(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.service.decide(ctx, id, false) }

  @Get() @RequirePermissions('users.read')
  list(@Auth() ctx: AuthContext) { return this.service.list(ctx) }

  @Post() @RequirePermissions('users.manage')
  create(@Auth() ctx: AuthContext, @Body(zod(CreateUserSchema)) body: ReturnType<typeof CreateUserSchema.parse>) {
    return this.service.create(ctx, body)
  }

  @Patch(':id/active') @RequirePermissions('users.manage')
  setActive(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: { isActive: boolean }) {
    return this.service.setActive(ctx, id, body?.isActive === true)
  }
}
