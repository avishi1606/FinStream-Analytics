import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MetricCalculationEngineImpl } from './metric-calculation.engine';
import type { MetricDefinitionBody } from '@paymentsx/shared';
import { Prisma } from '@prisma/client';

@Injectable()
export class MetricsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: MetricCalculationEngineImpl,
  ) {}

  listDefinitions() {
    return this.prisma.metricDefinition.findMany({
      where: { deletedAt: null, isActive: true },
      include: { methodology: { include: { currentVersion: true } } },
    });
  }

  async getDefinition(id: string) {
    const d = await this.prisma.metricDefinition.findFirst({
      where: { id, deletedAt: null },
      include: { methodology: { include: { currentVersion: true, versions: { orderBy: { version: 'desc' }, take: 10 } } } },
    });
    if (!d) throw new NotFoundException('Metric definition not found');
    return d;
  }

  async getByMetricKey(metricKey: string) {
    const d = await this.prisma.metricDefinition.findFirst({
      where: { metricKey, deletedAt: null, isActive: true },
      include: { methodology: { include: { currentVersion: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    if (!d) throw new NotFoundException('Metric not found');
    return d;
  }

  createDefinition(input: MetricDefinitionBody) {
    return this.prisma.metricDefinition.create({
      data: {
        methodologyId: input.methodologyId,
        metricKey: input.metricKey,
        aggregationJson: input.aggregationJson as Prisma.InputJsonValue,
        filtersJson: (input.filtersJson ?? undefined) as Prisma.InputJsonValue | undefined,
        groupByJson: (input.groupByJson ?? undefined) as Prisma.InputJsonValue | undefined,
        outputUnit: input.outputUnit,
        isActive: input.isActive ?? true,
      },
    });
  }

  async compute(id: string, periodStart: Date, periodEnd: Date, uploadId?: string) {
    const def = await this.getDefinition(id);
    const result = await this.engine.compute(def, { periodStart, periodEnd, uploadId });
    return this.prisma.metricResult.create({
      data: {
        metricDefinitionId: def.id,
        periodStart,
        periodEnd,
        dimensionsJson: (result.dimensions ?? undefined) as Prisma.InputJsonValue | undefined,
        value: result.value,
        sourceUploadId: uploadId,
      },
    });
  }

  async resultsForMetric(metricKey: string, limit = 50) {
    const def = await this.getByMetricKey(metricKey);
    // Order by createdAt so the most-recent compute wins for any consumer that
    // takes [0]. Different periods may interleave, but recency > period start.
    return this.prisma.metricResult.findMany({
      where: { metricDefinitionId: def.id },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  dashboardSummary() {
    // Order by createdAt so the most-recently-computed run wins for each metric
    // (otherwise a fresh month-long recompute would lose to an older single-day
    // result whose periodStart is later).
    return this.prisma.metricDefinition.findMany({
      where: { deletedAt: null, isActive: true },
      take: 20,
      include: {
        methodology: { select: { title: true, metricKey: true } },
        results: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
  }

  /**
   * Compute many metric definitions for the same period in one call.
   * Filters by data source and/or specific upload if given.
   * Returns a per-metric outcome list so the UI can show what worked / what didn't.
   */
  async recomputeBatch(opts: {
    periodStart: Date;
    periodEnd: Date;
    dataSourceIds?: string[];
    metricIds?: string[];
    uploadId?: string;
  }) {
    const defs = await this.prisma.metricDefinition.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(opts.metricIds && opts.metricIds.length ? { id: { in: opts.metricIds } } : {}),
      },
      include: { methodology: { select: { title: true } } },
    });
    const targets = defs.filter((d) => {
      if (!opts.dataSourceIds || opts.dataSourceIds.length === 0) return true;
      const dsId = (d.aggregationJson as any)?.dataSourceId;
      return typeof dsId === 'string' && opts.dataSourceIds.includes(dsId);
    });
    const results: Array<{
      metricDefinitionId: string;
      metricKey: string;
      title: string;
      status: 'ok' | 'failed';
      value?: number;
      error?: string;
    }> = [];
    for (const def of targets) {
      try {
        const r = await this.compute(def.id, opts.periodStart, opts.periodEnd, opts.uploadId);
        results.push({
          metricDefinitionId: def.id,
          metricKey: def.metricKey,
          title: def.methodology?.title ?? def.metricKey,
          status: 'ok',
          value: r.value,
        });
      } catch (err: any) {
        results.push({
          metricDefinitionId: def.id,
          metricKey: def.metricKey,
          title: def.methodology?.title ?? def.metricKey,
          status: 'failed',
          error: err?.message ?? String(err),
        });
      }
    }
    return {
      computed: results.filter((r) => r.status === 'ok').length,
      failed: results.filter((r) => r.status === 'failed').length,
      total: results.length,
      results,
    };
  }

  /** What can the user choose? Data sources, active metrics, and upload-derived period hints. */
  async scope() {
    const [defs, sources, uploads] = await Promise.all([
      this.prisma.metricDefinition.findMany({
        where: { deletedAt: null, isActive: true },
        include: { methodology: { select: { title: true } } },
      }),
      this.prisma.dataSource.findMany({
        where: { deletedAt: null },
        orderBy: { name: 'asc' },
      }),
      this.prisma.fileUpload.findMany({
        where: { deletedAt: null, status: 'PARSED' },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { dataSource: { select: { id: true, name: true } } },
      }),
    ]);

    const metrics = defs.map((d) => ({
      id: d.id,
      metricKey: d.metricKey,
      title: d.methodology?.title ?? d.metricKey,
      outputUnit: d.outputUnit,
      dataSourceId: (d.aggregationJson as any)?.dataSourceId ?? null,
      engine: (d.aggregationJson as any)?.engine ?? null,
    }));

    const usedSourceIds = new Set(metrics.map((m) => m.dataSourceId).filter(Boolean));

    const uploadHints = uploads.map((u) => {
      const er = (u.errorJson as any) ?? {};
      return {
        id: u.id,
        originalName: u.originalName,
        dataSourceId: u.dataSourceId,
        dataSourceName: u.dataSource?.name,
        createdAt: u.createdAt,
        rowCount: er.rowCount ?? null,
        minEventDate: er.minEventDate ?? null,
        maxEventDate: er.maxEventDate ?? null,
      };
    });

    return {
      dataSources: sources
        .filter((s) => usedSourceIds.has(s.id) || metrics.length === 0)
        .map((s) => ({
          id: s.id,
          name: s.name,
          metricCount: metrics.filter((m) => m.dataSourceId === s.id).length,
        })),
      metrics,
      uploads: uploadHints,
    };
  }
}
