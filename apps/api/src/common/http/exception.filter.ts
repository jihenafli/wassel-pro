import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common'

/** Format d'erreur unique : { statusCode, code, message, details? }. Les erreurs internes ne fuient jamais de détails. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions')

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse()
    const req = host.switchToHttp().getRequest()
    let status = HttpStatus.INTERNAL_SERVER_ERROR
    let message: string | string[] = 'Erreur interne du serveur'
    let code = 'INTERNAL_ERROR'

    if (exception instanceof HttpException) {
      status = exception.getStatus()
      const body: any = exception.getResponse()
      message = typeof body === 'string' ? body : body.message ?? exception.message
      code = (typeof body === 'object' && body.code) || (status === 401 ? 'UNAUTHORIZED' : status === 403 ? 'FORBIDDEN' : status === 404 ? 'NOT_FOUND' : status === 429 ? 'RATE_LIMITED' : 'HTTP_ERROR')
    } else {
      const pg = exception as { code?: string; message?: string; constraint?: string }
      if (pg?.code === '23505') { status = 409; code = 'CONFLICT'; message = 'Cet enregistrement existe déjà' }
      else if (pg?.code === '23503') { status = 400; code = 'INVALID_REFERENCE'; message = 'Référence invalide (élément introuvable ou appartenant à une autre société)' }
      else if (pg?.code === '23514' || pg?.code === '23000') { status = 400; code = 'CONSTRAINT_VIOLATION'; message = pg.message ?? 'Contrainte non respectée' }
      else this.logger.error(`${req.method} ${req.url} — ${(exception as Error)?.stack ?? exception}`)
    }

    res.status(status).json({ statusCode: status, code, message })
  }
}
