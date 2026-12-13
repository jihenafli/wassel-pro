import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { NestExpressApplication } from '@nestjs/platform-express'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { env, isProd } from './config/env'
import { AppModule } from './app.module'
import { csrfMiddleware } from './common/http/csrf.middleware'

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: env.NODE_ENV === 'test' ? ['error'] : ['error', 'warn', 'log'] })
  app.set('trust proxy', env.TRUST_PROXY)
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }))
  app.use(cookieParser())
  app.enableCors({ origin: env.APP_URL, credentials: true })
  app.setGlobalPrefix('api')

  // Limiteurs : global souple, strict sur l'authentification et sur le suivi public (anti-énumération).
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: true, legacyHeaders: false }))
  const strict = (limit: number) => rateLimit({ windowMs: 60_000, limit, standardHeaders: true, legacyHeaders: false, message: { statusCode: 429, code: 'RATE_LIMITED', message: 'Trop de requêtes. Patientez un instant.' } })
  app.use('/api/auth/login', strict(20))
  app.use('/api/auth/register', strict(10))
  app.use('/api/auth/forgot-password', strict(5))
  app.use('/api/tracking', strict(20))
  app.use(csrfMiddleware)

  if (!isProd) {
    const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('WASSEL PRO API').setVersion('1.0').addCookieAuth('session').build())
    SwaggerModule.setup('api/docs', app, doc)
  }
  return app
}

async function bootstrap() {
  const app = await createApp()
  await app.listen(env.PORT, '0.0.0.0')
  // eslint-disable-next-line no-console
  console.log(`API WASSEL PRO prête sur http://localhost:${env.PORT}/api${isProd ? '' : `  (Swagger : /api/docs)`}`)
}

if (require.main === module) void bootstrap()
