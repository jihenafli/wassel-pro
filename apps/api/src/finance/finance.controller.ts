import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'
import { CashCollectionSchema, ReverseEntrySchema, SettlementPaymentSchema, SettlementSchema } from '@wassel/shared'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { zod } from '../common/http/zod.pipe'
import { FinanceService } from './finance.service'
import { StatementService } from './statement.service'

@ApiTags('Finance')
@Controller('finance')
export class FinanceController {
  constructor(private readonly service: FinanceService, private readonly statements: StatementService) {}

  @Get('summary') @RequirePermissions('finance.manage')
  summary(@Auth() ctx: AuthContext) { return this.service.summary(ctx) }

  @Get('my-cod') @RequirePermissions('finance.read')
  myCod(@Auth() ctx: AuthContext) { return this.service.myCod(ctx) }

  @Get('cod-transactions') @RequirePermissions('finance.manage')
  cod(@Auth() ctx: AuthContext, @Query() q: Record<string, any>) { return this.service.codTransactions(ctx, q) }

  @Get('cash-collections') @RequirePermissions('finance.manage')
  collections(@Auth() ctx: AuthContext) { return this.service.cashCollections(ctx) }

  @Post('cash-collections') @RequirePermissions('finance.manage')
  createCollection(@Auth() ctx: AuthContext, @Body(zod(CashCollectionSchema)) body: ReturnType<typeof CashCollectionSchema.parse>) {
    return this.service.createCashCollection(ctx, body)
  }

  @Get('settlements') @RequirePermissions('finance.read')
  settlements(@Auth() ctx: AuthContext) { return this.service.settlements(ctx) }

  @Post('settlements') @RequirePermissions('finance.manage')
  createSettlement(@Auth() ctx: AuthContext, @Body(zod(SettlementSchema)) body: ReturnType<typeof SettlementSchema.parse>) {
    return this.service.createSettlement(ctx, body)
  }

  @Get('settlements/:id') @RequirePermissions('finance.read')
  settlement(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.service.settlementDetail(ctx, id) }

  @Get('settlements/:id/statement.pdf') @RequirePermissions('finance.read')
  async statement(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    const detail: any = await this.service.settlementDetail(ctx, id)
    const pdf = await this.statements.render(ctx, detail)
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="releve-${detail.reference}.pdf"` })
    return new StreamableFile(pdf)
  }

  @Post('settlements/:id/payments') @RequirePermissions('finance.manage')
  pay(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body(zod(SettlementPaymentSchema)) body: ReturnType<typeof SettlementPaymentSchema.parse>) {
    return this.service.paySettlement(ctx, id, body)
  }

  @Get('ledger') @RequirePermissions('finance.manage')
  ledger(@Auth() ctx: AuthContext) { return this.service.ledger(ctx) }

  @Post('ledger/:id/reverse') @RequirePermissions('finance.manage')
  reverse(@Auth() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body(zod(ReverseEntrySchema)) body: ReturnType<typeof ReverseEntrySchema.parse>) {
    return this.service.reverse(ctx, id, body.reason)
  }
}
