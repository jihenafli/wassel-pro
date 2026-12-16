import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import type { Request, Response } from 'express'
import { randomBytes } from 'crypto'
import { z } from 'zod'
import { ChangePasswordSchema, ForgotPasswordSchema, LoginSchema, RegisterRequestSchema, ResetPasswordSchema } from '@wassel/shared'
import { env, isProd } from '../config/env'
import { Public } from '../common/auth/decorators'
import { Auth } from '../common/auth/decorators'
import { SESSION_COOKIE } from '../common/auth/session.guard'
import type { AuthContext } from '../common/auth/auth.types'
import { CSRF_COOKIE } from '../common/http/csrf.middleware'
import { zod, ZodPipe } from '../common/http/zod.pipe'
import { AuthService } from './auth.service'

// Sans accountType, l'inscription est celle d'une société (compatibilité avec la première version de l'API).
const RegisterBody = z.preprocess((v) => ({ accountType: 'ADMIN', ...((v as object) ?? {}) }), RegisterRequestSchema)

@ApiTags('Authentification')
@Controller('auth')
export class AuthController {
  constructor(private readonly service: AuthService) {}

  private setCookies(res: Response, token: string) {
    const base = { secure: isProd, sameSite: 'lax' as const, path: '/', maxAge: env.SESSION_TTL_DAYS * 86_400_000 }
    res.cookie(SESSION_COOKIE, token, { ...base, httpOnly: true })
    res.cookie(CSRF_COOKIE, randomBytes(32).toString('hex'), { ...base, httpOnly: false })
  }

  @Public()
  @Post('register')
  async register(@Body(new ZodPipe(RegisterBody)) body: z.infer<typeof RegisterRequestSchema>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.service.register(body, req.ip, req.headers['user-agent'])
    if (result.pending) return { pending: true, companyName: result.companyName }
    this.setCookies(res, result.token!)
    return { user: result.user }
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body(zod(LoginSchema)) body: ReturnType<typeof LoginSchema.parse>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.service.login(body, req.ip, req.headers['user-agent'])
    this.setCookies(res, token)
    return { user }
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Auth() ctx: AuthContext, @Req() req: any, @Res({ passthrough: true }) res: Response) {
    await this.service.logout(ctx, req.sessionToken)
    res.clearCookie(SESSION_COOKIE, { path: '/' })
    res.clearCookie(CSRF_COOKIE, { path: '/' })
    return { message: 'Déconnecté' }
  }

  @Get('me')
  me(@Auth() ctx: AuthContext) {
    return this.service.toSessionUser(ctx)
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(200)
  forgot(@Body(zod(ForgotPasswordSchema)) body: ReturnType<typeof ForgotPasswordSchema.parse>) {
    return this.service.forgotPassword(body.email)
  }

  @Public()
  @Post('reset-password')
  @HttpCode(200)
  reset(@Body(zod(ResetPasswordSchema)) body: ReturnType<typeof ResetPasswordSchema.parse>) {
    return this.service.resetPassword(body.token, body.password)
  }

  @Post('change-password')
  @HttpCode(200)
  change(@Auth() ctx: AuthContext, @Body(zod(ChangePasswordSchema)) body: ReturnType<typeof ChangePasswordSchema.parse>) {
    return this.service.changePassword(ctx, body.currentPassword, body.newPassword)
  }
}
