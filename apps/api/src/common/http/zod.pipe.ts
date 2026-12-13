import { ArgumentMetadata, BadRequestException, PipeTransform } from '@nestjs/common'
import type { ZodTypeAny } from 'zod'

/** Valide le corps / les paramètres avec un schéma Zod partagé avec le frontend. */
export class ZodPipe<T extends ZodTypeAny> implements PipeTransform {
  constructor(private readonly schema: T) {}
  transform(value: unknown, _meta: ArgumentMetadata): ReturnType<T['parse']> {
    const result = this.schema.safeParse(value ?? {})
    if (!result.success) {
      const message = result.error.issues.map((i) => (i.path.length ? `${i.path.join('.')} : ${i.message}` : i.message))
      throw new BadRequestException({ message, code: 'VALIDATION_ERROR' })
    }
    return result.data
  }
}
export const zod = <T extends ZodTypeAny>(schema: T) => new ZodPipe(schema)
