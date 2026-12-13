import { Module } from '@nestjs/common'
import { FinanceController } from './finance.controller'
import { FinanceService } from './finance.service'
import { StatementService } from './statement.service'

@Module({ controllers: [FinanceController], providers: [FinanceService, StatementService] })
export class FinanceModule {}
