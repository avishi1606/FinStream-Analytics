import { BadRequestException, Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import { MetricsService } from '../metrics/metrics.service';
import { PrismaService } from '../prisma/prisma.service';

type RecomputeBody = {
  periodStart: string;
  periodEnd: string;
  dataSourceIds?: string[];
  metricIds?: string[];
  uploadId?: string;
};

@ApiTags('dashboard')
@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DashboardController {
  constructor(
    private readonly metrics: MetricsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('summary')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  async summary() {
    const [metrics, recentUploads, recentInsights] = await Promise.all([
      this.metrics.dashboardSummary(),
      this.prisma.fileUpload.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { dataSource: { select: { name: true } } },
      }),
      this.prisma.aIInsight.findMany({ orderBy: { createdAt: 'desc' }, take: 5 }),
    ]);
    return { metrics, recentUploads, recentInsights };
  }

  /** What data sources, metrics, and uploads can the user choose from? */
  @Get('scope')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  scope() {
    return this.metrics.scope();
  }

  /**
   * Run a batch compute for active metrics over the given period.
   * Optionally narrow by data sources, metric IDs, or a specific upload.
   */
  @Post('recompute')
  @Permissions(PermissionCode.ANALYSIS_WRITE)
  async recompute(@Body() body: RecomputeBody) {
    const ps = new Date(body.periodStart);
    const pe = new Date(body.periodEnd);
    if (Number.isNaN(ps.getTime()) || Number.isNaN(pe.getTime())) {
      throw new BadRequestException('Invalid periodStart or periodEnd');
    }
    if (pe < ps) {
      throw new BadRequestException('periodEnd must be on or after periodStart');
    }
    return this.metrics.recomputeBatch({
      periodStart: ps,
      periodEnd: pe,
      dataSourceIds: body.dataSourceIds,
      metricIds: body.metricIds,
      uploadId: body.uploadId,
    });
  }
}
