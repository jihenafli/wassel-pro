import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import type { Response } from 'express'
import { ApiTags } from '@nestjs/swagger'
import { UpdateBrandingSchema, UpdateSettingsSchema } from '@wassel/shared'
import { Auth, Public, RequirePermissions } from '../common/auth/decorators'
import type { AuthContext } from '../common/auth/auth.types'
import { DbService } from '../common/database/db.service'
import { zod } from '../common/http/zod.pipe'
import { audit } from '../common/util/audit'
import { NotFoundException } from '@nestjs/common'

@ApiTags('Société')
@Controller('companies')
export class CompaniesController {
  constructor(private readonly db: DbService) {}

  /** Branding public d'une société (landing, suivi) — uniquement nom, logo et couleurs. */
  @Public()
  @Get('public/:slug')
  async publicBranding(@Param('slug') slug: string) {
    const [row] = await this.db.system<{ b: any }>('SELECT public_company_branding($1) AS b', [slug])
    if (!row?.b) throw new NotFoundException('Société introuvable')
    return row.b
  }

  /** Logo public d'une société (image servie avec cache) : utilisé par les pages de connexion et les tableaux de bord. */
  @Public()
  @Get('public/:slug/logo')
  async publicLogo(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    const [row] = await this.db.system<{ mime: string; data: Buffer }>('SELECT * FROM public_company_logo($1)', [slug])
    if (!row) throw new NotFoundException('Logo introuvable')
    res.set({ 'Content-Type': row.mime, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' })
    return new StreamableFile(row.data)
  }

  @Get('me')
  async me(@Auth() ctx: AuthContext) {
    return this.db.one(ctx.companyId, `SELECT c.id, c.name, c.trade_name, c.slug, c.email, c.phone, c.address, c.city, c.governorate, c.logo_url, c.primary_color, c.secondary_color,
                                           c.currency, c.timezone, s.idle_alert_hour
                                      FROM companies c LEFT JOIN company_settings s ON s.company_id = c.id WHERE c.id = $1`, [ctx.companyId])
  }

  @Patch('me/settings')
  @RequirePermissions('company.manage')
  async settings(@Auth() ctx: AuthContext, @Body(zod(UpdateSettingsSchema)) body: ReturnType<typeof UpdateSettingsSchema.parse>) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      await tx.query('UPDATE company_settings SET idle_alert_hour = $1', [body.idleAlertHour])
      await audit(tx, ctx.companyId, ctx.userId, 'company.settings_updated', 'company_settings', null, body as any, ctx.ip)
      return body
    })
  }

  /** Téléversement du logo (PNG, JPEG ou WebP, 200 Ko maximum). Le type est vérifié sur le contenu, pas sur le nom du fichier. */
  @Post('me/logo')
  @RequirePermissions('company.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 200_000 } }))
  async uploadLogo(@Auth() ctx: AuthContext, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Fichier image requis (champ "file", 200 Ko maximum).')
    const b = file.buffer
    const mime = b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ? 'image/png'
      : b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'image/jpeg'
      : b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : null
    if (!mime) throw new BadRequestException('Format non pris en charge : utilisez PNG, JPEG ou WebP.')
    return this.db.tenant(ctx.companyId, async (tx) => {
      await tx.query(`INSERT INTO company_logos (company_id, mime, data) VALUES ($1, $2, $3)
                      ON CONFLICT (company_id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, updated_at = now()`, [ctx.companyId, mime, b])
      const logoUrl = `/api/companies/public/${ctx.company.slug}/logo?v=${Date.now()}`
      await tx.query('UPDATE companies SET logo_url = $1 WHERE id = $2', [logoUrl, ctx.companyId])
      await audit(tx, ctx.companyId, ctx.userId, 'company.logo_updated', 'companies', ctx.companyId, undefined, ctx.ip)
      return { logoUrl }
    })
  }

  @Delete('me/logo')
  @RequirePermissions('company.manage')
  async removeLogo(@Auth() ctx: AuthContext) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      await tx.query('DELETE FROM company_logos WHERE company_id = $1', [ctx.companyId])
      await tx.query('UPDATE companies SET logo_url = NULL WHERE id = $1', [ctx.companyId])
      await audit(tx, ctx.companyId, ctx.userId, 'company.logo_removed', 'companies', ctx.companyId, undefined, ctx.ip)
      return { logoUrl: null }
    })
  }

  @Patch('me')
  @RequirePermissions('company.manage')
  async update(@Auth() ctx: AuthContext, @Body(zod(UpdateBrandingSchema)) body: ReturnType<typeof UpdateBrandingSchema.parse>) {
    return this.db.tenant(ctx.companyId, async (tx) => {
      const map: Record<string, string> = { name: 'name', tradeName: 'trade_name', email: 'email', phone: 'phone', address: 'address', city: 'city', primaryColor: 'primary_color', secondaryColor: 'secondary_color' }
      const sets: string[] = []; const params: any[] = []
      for (const [k, col] of Object.entries(map)) if ((body as any)[k] !== undefined) { params.push((body as any)[k]); sets.push(`${col} = $${params.length}`) }
      if (!sets.length) return this.db.one(ctx.companyId, 'SELECT * FROM companies WHERE id = $1', [ctx.companyId])
      params.push(ctx.companyId)
      const { rows } = await tx.query(`UPDATE companies SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id, name, trade_name, slug, primary_color, secondary_color`, params)
      await audit(tx, ctx.companyId, ctx.userId, 'company.updated', 'companies', ctx.companyId, body as any, ctx.ip)
      return rows[0]
    })
  }
}
