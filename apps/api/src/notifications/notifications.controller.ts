import { Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import type { Request } from 'express';
import type { User, Role, RoleAssignment } from '@prisma/client';

type AuthedRequest = Request & {
  user: User & { roleAssignments: (RoleAssignment & { role: Role })[] };
};

@ApiTags('notifications')
@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  @Get()
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  list(@Req() req: AuthedRequest) {
    return this.svc.listForUser(req.user.id);
  }

  @Patch(':id/read')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  markRead(@Req() req: AuthedRequest, @Param('id') id: string) {
    return this.svc.markRead(id, req.user.id);
  }
}
