import { Body, Controller, Get, Param, Patch } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { UpdateBrandingSchema } from '@wassel/shared'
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

  @Get('me')
  async me(@Auth() ctx: AuthContext) {
    return this.db.one(ctx.companyId, 'SELECT id, name, trade_name, slug, email, phone, address, city, governorate, logo_url, primary_color, secondary_color, currency, timezone FROM companies WHERE id = $1', [ctx.companyId])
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
