import { Module } from '@nestjs/common'
import { UsersModule } from '../users/users.module'
import { DriversController } from './drivers.controller'
import { DriversService } from './drivers.service'

@Module({ imports: [UsersModule], controllers: [DriversController], providers: [DriversService] })
export class DriversModule {}
