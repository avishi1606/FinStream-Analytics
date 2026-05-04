import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AlertsService } from './alerts.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import { createAlertSchema } from '@paymentsx/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

@ApiTags('alerts')
@Controller('alerts')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AlertsController {
  constructor(private readonly svc: AlertsService) {}

  @Get()
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  list() {
    return this.svc.list();
  }

  @Get(':id')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  get(@Param('id') id: string) {
    return this.svc.get(id);
  }

  @Post()
  @Permissions(PermissionCode.ALERTS_MANAGE)
  create(@Body(new ZodValidationPipe(createAlertSchema)) body: Parameters<AlertsService['create']>[0]) {
    return this.svc.create(body);
  }

  @Patch(':id/state')
  @Permissions(PermissionCode.ALERTS_MANAGE)
  state(@Param('id') id: string, @Body() body: { state: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' }) {
    return this.svc.updateState(id, body.state);
  }
}
