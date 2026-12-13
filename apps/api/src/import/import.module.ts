import { Module } from '@nestjs/common'
import { ShipmentsModule } from '../shipments/shipments.module'
import { ImportController } from './import.controller'
import { ImportService } from './import.service'

@Module({ imports: [ShipmentsModule], controllers: [ImportController], providers: [ImportService] })
export class ImportModule {}
