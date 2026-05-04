import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { MetricsService } from './metrics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import { metricDefinitionBodySchema } from '@paymentsx/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

@ApiTags('metrics')
@Controller('metrics')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class MetricsController {
  constructor(private readonly svc: MetricsService) {}

  @Get('definitions')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  listDefinitions() {
    return this.svc.listDefinitions();
  }

  @Get('definitions/:id')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  getDefinition(@Param('id') id: string) {
    return this.svc.getDefinition(id);
  }

  @Get('by-key/:metricKey')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  byKey(@Param('metricKey') metricKey: string) {
    return this.svc.getByMetricKey(metricKey);
  }

  @Get('by-key/:metricKey/results')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  results(@Param('metricKey') metricKey: string) {
    return this.svc.resultsForMetric(metricKey);
  }

  @Post('definitions')
  @Permissions(PermissionCode.ANALYSIS_WRITE)
  create(
    @Body(new ZodValidationPipe(metricDefinitionBodySchema))
    body: Parameters<MetricsService['createDefinition']>[0],
  ) {
    return this.svc.createDefinition(body);
  }

  @Post('definitions/:id/compute')
  @Permissions(PermissionCode.ANALYSIS_WRITE)
  compute(
    @Param('id') id: string,
    @Query('periodStart') periodStart: string,
    @Query('periodEnd') periodEnd: string,
    @Query('uploadId') uploadId?: string,
  ) {
    return this.svc.compute(id, new Date(periodStart), new Date(periodEnd), uploadId);
  }
}
