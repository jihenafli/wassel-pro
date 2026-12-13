import { BadRequestException, Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ApiTags } from '@nestjs/swagger'
import { Auth, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { ImportService } from './import.service'

const upload = FileInterceptor('file', { limits: { fileSize: 1_000_000 } })

@ApiTags('Import')
@Controller('import/shipments')
export class ImportController {
  constructor(private readonly service: ImportService) {}

  @Post('preview') @RequirePermissions('shipments.create') @UseInterceptors(upload)
  preview(@Auth() ctx: AuthContext, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Fichier CSV requis (champ "file").')
    return this.service.preview(ctx, file.buffer)
  }

  @Post() @RequirePermissions('shipments.create') @UseInterceptors(upload)
  commit(@Auth() ctx: AuthContext, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Fichier CSV requis (champ "file").')
    return this.service.commit(ctx, file.buffer, file.originalname)
  }
}
