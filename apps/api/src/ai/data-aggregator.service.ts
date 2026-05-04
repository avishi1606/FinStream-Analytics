import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type BreakdownEntry = {
  key: string;
  total: number;
  success: number;
  successRatePct: number;
  sharePct: number;
};

export type DataSnapshot = {
  dataSourceId: string | null;
  dataSourceName: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  totalRows: number;
  totalSuccess: number;
  totalNonSuccess: number;
  overallSuccessRatePct: number;
  successField: string;
  successValues: string[];
  byOrderStatus: BreakdownEntry[];
  byPaymentGateway: BreakdownEntry[];
  byPaymentMethod: BreakdownEntry[];
  byProductType: BreakdownEntry[];
  byCountry: BreakdownEntry[];
  byUserType: BreakdownEntry[];
  byGatewayMethod: BreakdownEntry[];
  topCancellationReasons: BreakdownEntry[];
  perDay: { date: string; total: number; success: number; successRatePct: number }[];
};

export type SnapshotOptions = {
  dataSourceId?: string;
  periodStart?: Date;
  periodEnd?: Date;
  successField?: string;
  successValues?: string[];
  topN?: number;
};

/**
 * Computes aggregations over IngestedRow data so the AI layer (deterministic
 * engine and LLM prompt context) has real numbers to reason over.
 *
 * Defaults to the most-recent calendar day with data when no period is given.
 */
@Injectable()
export class DataAggregatorService {
  constructor(private readonly prisma: PrismaService) {}

  async snapshot(opts: SnapshotOptions = {}): Promise<DataSnapshot> {
    const successField = opts.successField ?? 'order_status';
    const successValues = (opts.successValues ?? ['success']).map((v) => String(v));
    const topN = opts.topN ?? 15;

    const dataSourceId = opts.dataSourceId ?? (await this.pickPrimaryDataSourceId());
    const dataSource = dataSourceId
      ? await this.prisma.dataSource.findUnique({ where: { id: dataSourceId }, select: { name: true } })
      : null;

    let periodStart = opts.periodStart;
    let periodEnd = opts.periodEnd;
    if (!periodStart && !periodEnd) {
      const range = await this.latestDayRange(dataSourceId ?? undefined);
      if (range) {
        periodStart = range.start;
        periodEnd = range.end;
      }
    }

    const where: Prisma.IngestedRowWhereInput = {};
    if (dataSourceId) where.dataSourceId = dataSourceId;
    if (periodStart || periodEnd) {
      where.eventDate = {};
      if (periodStart) where.eventDate.gte = periodStart;
      if (periodEnd) where.eventDate.lte = periodEnd;
    }

    const rows = await this.prisma.ingestedRow.findMany({
      where,
      select: { dataJson: true, eventDate: true },
    });
    const data = rows.map((r) => ({
      json: r.dataJson as Record<string, unknown>,
      eventDate: r.eventDate ?? null,
    }));

    const isSuccess = (r: Record<string, unknown>) =>
      successValues.includes(String(r[successField] ?? ''));

    const totalRows = data.length;
    const totalSuccess = data.filter((r) => isSuccess(r.json)).length;

    const breakdown = (col: string, n = topN, includeBlankAs = '(unknown)'): BreakdownEntry[] => {
      const map = new Map<string, { total: number; success: number }>();
      for (const r of data) {
        const raw = r.json[col];
        const key = raw == null || raw === '' ? includeBlankAs : String(raw);
        const cur = map.get(key) ?? { total: 0, success: 0 };
        cur.total += 1;
        if (isSuccess(r.json)) cur.success += 1;
        map.set(key, cur);
      }
      return Array.from(map.entries())
        .map(([key, v]) => ({
          key,
          total: v.total,
          success: v.success,
          successRatePct: v.total ? (v.success / v.total) * 100 : 0,
          sharePct: totalRows ? (v.total / totalRows) * 100 : 0,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, n);
    };

    const breakdownComposite = (cols: string[], n = topN): BreakdownEntry[] => {
      const map = new Map<string, { total: number; success: number }>();
      for (const r of data) {
        const parts = cols.map((c) => {
          const v = r.json[c];
          return v == null || v === '' ? '(unknown)' : String(v);
        });
        const key = parts.join(' | ');
        const cur = map.get(key) ?? { total: 0, success: 0 };
        cur.total += 1;
        if (isSuccess(r.json)) cur.success += 1;
        map.set(key, cur);
      }
      return Array.from(map.entries())
        .map(([key, v]) => ({
          key,
          total: v.total,
          success: v.success,
          successRatePct: v.total ? (v.success / v.total) * 100 : 0,
          sharePct: totalRows ? (v.total / totalRows) * 100 : 0,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, n);
    };

    const cancellationReasons = (() => {
      const cancelled = data.filter((r) => {
        const s = String(r.json[successField] ?? '').toLowerCase();
        return s === 'cancelled' || s === 'canceled' || s === 'failed';
      });
      const map = new Map<string, { total: number; success: number }>();
      for (const r of cancelled) {
        const raw = r.json['reason'];
        const key = raw == null || raw === '' ? '(no reason given)' : String(raw);
        const cur = map.get(key) ?? { total: 0, success: 0 };
        cur.total += 1;
        map.set(key, cur);
      }
      const denom = cancelled.length;
      return Array.from(map.entries())
        .map(([key, v]) => ({
          key,
          total: v.total,
          success: 0,
          successRatePct: 0,
          sharePct: denom ? (v.total / denom) * 100 : 0,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, topN);
    })();

    const perDay = (() => {
      const map = new Map<string, { total: number; success: number }>();
      for (const r of data) {
        if (!r.eventDate) continue;
        const d = r.eventDate.toISOString().slice(0, 10);
        const cur = map.get(d) ?? { total: 0, success: 0 };
        cur.total += 1;
        if (isSuccess(r.json)) cur.success += 1;
        map.set(d, cur);
      }
      return Array.from(map.entries())
        .map(([date, v]) => ({
          date,
          total: v.total,
          success: v.success,
          successRatePct: v.total ? (v.success / v.total) * 100 : 0,
        }))
        .sort((a, b) => a.date.localeCompare(b.date));
    })();

    return {
      dataSourceId: dataSourceId ?? null,
      dataSourceName: dataSource?.name ?? null,
      periodStart: periodStart ? periodStart.toISOString() : null,
      periodEnd: periodEnd ? periodEnd.toISOString() : null,
      totalRows,
      totalSuccess,
      totalNonSuccess: totalRows - totalSuccess,
      overallSuccessRatePct: totalRows ? (totalSuccess / totalRows) * 100 : 0,
      successField,
      successValues,
      byOrderStatus: breakdown('order_status'),
      byPaymentGateway: breakdown('payment_gateway'),
      byPaymentMethod: breakdown('payment_method'),
      byProductType: breakdown('product_types'),
      byCountry: breakdown('order_country'),
      byUserType: breakdown('user_type', 5),
      byGatewayMethod: breakdownComposite(['payment_gateway', 'payment_method']),
      topCancellationReasons: cancellationReasons,
      perDay,
    };
  }

  private async pickPrimaryDataSourceId(): Promise<string | null> {
    const groups = await this.prisma.ingestedRow.groupBy({
      by: ['dataSourceId'],
      _count: { _all: true },
      orderBy: { _count: { dataSourceId: 'desc' } },
      take: 1,
    });
    return groups[0]?.dataSourceId ?? null;
  }

  private async latestDayRange(dataSourceId?: string) {
    const where: Prisma.IngestedRowWhereInput = { eventDate: { not: null } };
    if (dataSourceId) where.dataSourceId = dataSourceId;
    const latest = await this.prisma.ingestedRow.findFirst({
      where,
      orderBy: { eventDate: 'desc' },
      select: { eventDate: true },
    });
    if (!latest?.eventDate) return null;
    const day = new Date(latest.eventDate);
    const start = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 0, 0, 0, 0));
    const end = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 23, 59, 59, 999));
    return { start, end };
  }
}
