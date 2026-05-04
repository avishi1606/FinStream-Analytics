import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../common/decorators/roles.decorator.js';
import { PERMISSIONS_KEY } from '../../common/decorators/permissions.decorator.js';
import type { PermissionCode, RoleName } from '@paymentsx/shared';
import type { User, Role, RoleAssignment } from '@prisma/client';

type UserWithRoles = User & { roleAssignments: (RoleAssignment & { role: Role })[] };

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<RoleName[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<PermissionCode[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles?.length && !requiredPermissions?.length) {
      return true;
    }

    const req = context.switchToHttp().getRequest<{ user?: UserWithRoles }>();
    const user = req.user;
    if (!user) throw new ForbiddenException();

    const roleNames = new Set(user.roleAssignments.map((a) => a.role.name as RoleName));
    const permissions = new Set(
      user.roleAssignments.flatMap((a) => a.role.permissions as PermissionCode[]),
    );

    if (requiredRoles?.length) {
      const ok = requiredRoles.some((r) => roleNames.has(r));
      if (!ok) throw new ForbiddenException('Insufficient role');
    }

    if (requiredPermissions?.length) {
      const ok = requiredPermissions.every((p) => permissions.has(p));
      if (!ok) throw new ForbiddenException('Missing permission');
    }

    return true;
  }
}
