import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DataSourcesService } from './data-sources.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import {
  createDataSourceSchema,
  updateDataSourceSchema,
} from '@paymentsx/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

@ApiTags('data-sources')
@Controller('data-sources')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DataSourcesController {
  constructor(private readonly svc: DataSourcesService) {}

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
  @Permissions(PermissionCode.ADMIN_SETTINGS)
  create(@Body(new ZodValidationPipe(createDataSourceSchema)) body: Parameters<DataSourcesService['create']>[0]) {
    return this.svc.create(body);
  }

  @Patch(':id')
  @Permissions(PermissionCode.ADMIN_SETTINGS)
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateDataSourceSchema)) body: Parameters<DataSourcesService['update']>[1],
  ) {
    return this.svc.update(id, body);
  }

  @Delete(':id')
  @Permissions(PermissionCode.ADMIN_SETTINGS)
  remove(@Param('id') id: string) {
    return this.svc.softDelete(id);
  }
}
