import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from '@nestjs/common'
import { map } from 'rxjs/operators'

/** Enveloppe uniforme { success, data }. Les fichiers (PDF) et les réponses déjà brutes sont laissés intacts. */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(map((data) => (data instanceof StreamableFile || Buffer.isBuffer(data) ? data : { success: true, data })))
  }
}
