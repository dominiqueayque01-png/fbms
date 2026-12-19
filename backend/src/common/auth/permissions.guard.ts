import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionCode, RoleCode } from '../constants/domain.constants';
import { AuthenticatedUser } from './authenticated-user.interface';
import { PERMISSIONS_KEY, ROLES_KEY } from './decorators';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<PermissionCode[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredRoles = this.reflector.getAllAndOverride<RoleCode[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredPermissions?.length && !requiredRoles?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user || !user.isActive) {
      throw new ForbiddenException('Active authenticated user required.');
    }

    if (requiredRoles?.length) {
      const hasRole = requiredRoles.some((role) => user.roles.includes(role));
      if (!hasRole) {
        throw new ForbiddenException('Insufficient role privileges for this action.');
      }
    }

    if (requiredPermissions?.length) {
      const hasAllPerms = requiredPermissions.every((perm) => user.permissions.includes(perm));
      if (!hasAllPerms) {
        throw new ForbiddenException('Insufficient permissions for this action.');
      }
    }

    return true;
  }
}
