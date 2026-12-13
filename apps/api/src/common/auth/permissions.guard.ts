import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Permission } from '@wassel/shared'
import { IS_PUBLIC, PERMISSIONS_KEY } from './decorators'

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()]
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true
    const required = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, targets)
    if (!required?.length) return true
    const auth = context.switchToHttp().getRequest().auth
    if (!auth) throw new ForbiddenException('Accès refusé')
    const missing = required.filter((p) => !auth.permissions.includes(p))
    if (missing.length) throw new ForbiddenException('Permission insuffisante pour cette action')
    return true
  }
}
