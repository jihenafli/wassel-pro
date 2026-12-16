import { Global, Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { env } from './config/env'
import { DatabaseModule } from './common/database/db.service'
import { SessionGuard } from './common/auth/session.guard'
import { PermissionsGuard } from './common/auth/permissions.guard'
import { AllExceptionsFilter } from './common/http/exception.filter'
import { ResponseInterceptor } from './common/http/response.interceptor'
import { AuthModule } from './auth/auth.module'
import { CompaniesModule } from './companies/companies.module'
import { UsersModule } from './users/users.module'
import { ClientsModule } from './clients/clients.module'
import { DriversModule } from './drivers/drivers.module'
import { ShipmentsModule } from './shipments/shipments.module'
import { FinanceModule } from './finance/finance.module'
import { TrackingModule } from './tracking/tracking.module'
import { DashboardModule } from './dashboard/dashboard.module'
import { AiModule } from './ai/ai.module'
import { LabelsModule } from './labels/labels.module'
import { ImportModule } from './import/import.module'
import { TrashModule } from './trash/trash.module'
import { AuditModule } from './audit/audit.module'
import { ReferenceModule } from './reference/reference.module'
import { PlanningModule } from './planning/planning.module'
import { FleetModule } from './fleet/fleet.module'
import { AlertsModule } from './alerts/alerts.module'

@Global()
@Module({
  imports: [JwtModule.register({ global: true, secret: env.SESSION_SECRET, signOptions: { expiresIn: `${env.SESSION_TTL_DAYS}d` } })],
  exports: [JwtModule],
})
class SecurityModule {}

@Module({
  imports: [DatabaseModule, SecurityModule, AuthModule, CompaniesModule, UsersModule, ClientsModule, DriversModule, ShipmentsModule, FinanceModule, TrackingModule, DashboardModule, AiModule, LabelsModule, ImportModule, TrashModule, AuditModule, ReferenceModule, PlanningModule, FleetModule, AlertsModule],
  providers: [
    // Sécurité par défaut : toutes les routes exigent une session, sauf @Public().
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
