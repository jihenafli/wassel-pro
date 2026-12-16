import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { PlanAddSchema } from '@wassel/shared'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { zod } from '../common/http/zod.pipe'
import { todayTunis } from '../common/util/helpers'
import { PlanningService } from './planning.service'

const isDate = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : todayTunis())

@ApiTags('Planning')
@Controller('planning')
export class PlanningController {
  constructor(private readonly service: PlanningService) {}

  // Lecture : le personnel voit tous les livreurs ; un livreur ne voit que son planning (forcé côté service).
  @Get('day') @RequirePermissions('planning.manage')
  day(@Auth() ctx: AuthContext, @Query('date') date?: string, @Query('driverId') driverId?: string, @Query('history') history?: string) {
    return this.service.day(ctx, isDate(date), driverId, history === '1')
  }

  @Get('calendar') @RequirePermissions('planning.manage')
  calendar(@Auth() ctx: AuthContext, @Query('month') month: string, @Query('driverId') driverId?: string) {
    return this.service.calendar(ctx, month, driverId)
  }

  @Get('available') @RequirePermissions('planning.manage')
  available(@Auth() ctx: AuthContext, @Query('driverId') driverId?: string) { return this.service.available(ctx, driverId) }

  @Post() @RequirePermissions('planning.manage')
  add(@Auth() ctx: AuthContext, @Body(zod(PlanAddSchema)) body: ReturnType<typeof PlanAddSchema.parse>) { return this.service.add(ctx, body) }

  @Delete(':id') @RequirePermissions('planning.manage')
  remove(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.service.remove(ctx, id) }
}
