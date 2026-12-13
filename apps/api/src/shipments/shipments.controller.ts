import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { z } from 'zod'
import { AssignDriverSchema, ChangeStatusSchema, CreateShipmentSchema, UpdateShipmentSchema } from '@wassel/shared'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { zod } from '../common/http/zod.pipe'
import { ShipmentsService } from './shipments.service'

const BulkAssign = z.object({ shipmentIds: z.array(z.string().uuid()).min(1).max(200), driverId: z.string().uuid() })

@ApiTags('Colis')
@Controller('shipments')
export class ShipmentsController {
  constructor(private readonly service: ShipmentsService) {}

  @Get() @RequirePermissions('shipments.read')
  list(@Auth() ctx: AuthContext, @Query() query: Record<string, any>) { return this.service.list(ctx, query) }

  @Post() @RequirePermissions('shipments.create')
  create(@Auth() ctx: AuthContext, @Body(zod(CreateShipmentSchema)) body: ReturnType<typeof CreateShipmentSchema.parse>) {
    return this.service.create(ctx, body)
  }

  @Post('bulk-assign') @RequirePermissions('shipments.assign')
  bulkAssign(@Auth() ctx: AuthContext, @Body(zod(BulkAssign)) body: z.infer<typeof BulkAssign>) {
    return this.service.assign(ctx, body.shipmentIds, body.driverId)
  }

  @Get(':id') @RequirePermissions('shipments.read')
  get(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.service.get(ctx, id) }

  @Patch(':id') @RequirePermissions('shipments.update', 'shipments.create')
  update(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body(zod(UpdateShipmentSchema)) body: ReturnType<typeof UpdateShipmentSchema.parse>) {
    return this.service.update(ctx, id, body)
  }

  @Post(':id/status') @RequirePermissions('shipments.update')
  changeStatus(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body(zod(ChangeStatusSchema)) body: ReturnType<typeof ChangeStatusSchema.parse>) {
    return this.service.changeStatus(ctx, id, body)
  }

  @Post(':id/assign') @RequirePermissions('shipments.assign')
  assign(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body(zod(AssignDriverSchema)) body: ReturnType<typeof AssignDriverSchema.parse>) {
    return this.service.assign(ctx, [id], body.driverId)
  }

  @Delete(':id') @RequirePermissions('shipments.delete')
  remove(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.service.remove(ctx, id) }
}
