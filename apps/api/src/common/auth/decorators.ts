import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common'
import type { Permission } from '@wassel/shared'
import type { AuthContext } from './auth.types'

export const IS_PUBLIC = 'isPublic'
export const PERMISSIONS_KEY = 'permissions'

/** Route sans authentification (connexion, inscription, suivi public…). Tout le reste est protégé par défaut. */
export const Public = () => SetMetadata(IS_PUBLIC, true)
/** Permissions requises (toutes). Vérifiées côté backend par PermissionsGuard. */
export const RequirePermissions = (...permissions: Permission[]) => SetMetadata(PERMISSIONS_KEY, permissions)

export const Auth = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthContext => ctx.switchToHttp().getRequest().auth)
