import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { PermissionCode, RoleCode } from '../constants/domain.constants';
import { AuthenticatedUser } from './authenticated-user.interface';

export const PERMISSIONS_KEY = 'fbms_required_permissions';
export const ROLES_KEY = 'fbms_required_roles';

export const RequirePermissions = (...permissions: PermissionCode[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const RequireRoles = (...roles: RoleCode[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthenticatedUser }>();
    return request.user;
  },
);
