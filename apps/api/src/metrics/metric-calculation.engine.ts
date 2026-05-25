import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import type { MetricDefinition } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface MetricCalculationContext {
  periodStart: Date;
  periodEnd: Date;
  uploadId?: string;
}

export interface MetricCalculationEngine {
  compute(
    definition: MetricDefinition,
    ctx: MetricCalculationContext,
  ): Promise<{ value: number; dimensions?: Record<string, unknown> }>;
}

/**
 * Filter operators applied to a normalized JSONB row column value.
 * The spec lives in MetricDefinition.aggregationJson — never hardcoded.
 */
type FilterOp = {
  eq?: string | number;
  in?: (string | number)[];
  nin?: (string | number)[];
  not?: string | number;
  isNotNull?: boolean;
  isNull?: boolean;
  gt?: number;
  gte?: number;
  lt?: number;
  lte?: number;
  contains?: string;
};

type FilterMap = Record<string, FilterOp>;

type CountRatioSpec = {
  engine: 'count_ratio_v1';
  dataSourceId: string;
  numerator: { where?: FilterMap };
  denominator?: { where?: FilterMap };
  multiplier?: number;
};

type CountSpec = {
  engine: 'count_v1';
  dataSourceId: string;
  where?: FilterMap;
};

/**
 * grouped_count_ratio_avg_v1
 *
 * For each group (defined by `groupBy` columns), computes
 *   group_rate = (count(rows matching numerator.where) / count(rows matching denominator.where or all))
 *                * multiplier
 * and returns the simple average of those group rates.
 *
 * Use this when every group should be weighted equally regardless of size — e.g.
 * "average success rate across payment gateways". Different from count_ratio_v1, which
 * computes one count-weighted overall rate.
 *
 * Tunables:
 *   - where:           pre-filter applied to rows before grouping (e.g. drop blank groups)
 *   - minDenominator:  groups with fewer denominator rows than this are excluded from AVG
 *   - excludeBlankGroupKeys: drop groups whose groupBy values are null/empty strings
 */
type GroupedCountRatioAvgSpec = {
  engine: 'grouped_count_ratio_avg_v1';
  dataSourceId: string;
  groupBy: string[];
  where?: FilterMap;
  numerator: { where?: FilterMap };
  denominator?: { where?: FilterMap };
  minDenominator?: number;
  excludeBlankGroupKeys?: boolean;
  multiplier?: number;
};

/**
 * currency_normalised_ratio_v1
 *
 * Sum-based ratio engine for value/amount aggregation across rows that may live
 * in different currencies. Each row is converted to a common base currency using
 * a configurable FX-rate map keyed on the row's currency column, then numerator
 * and denominator are independent sums of those converted values. Useful for:
 *
 *   • Payment processing cost (sum(fees) / sum(captures) * 100) across multi-currency
 *     gateway holding accounts.
 *   • Average ticket size, refund ratio, payout/capture ratio etc.
 *
 * The spec lives in MetricDefinition.aggregationJson — never hardcoded:
 *
 *   {
 *     "engine": "currency_normalised_ratio_v1",
 *     "dataSourceId": "...",
 *     "amountField":   "holding_currency_amount",   // numeric column on row
 *     "currencyField": "holding_currency",          // currency column on row
 *     "baseCurrency":  "EUR",
 *     "fxRates":       { "EUR": 1, "USD": 0.855652, "GBP": 1.157930 },
 *     "where":         { ...optional pre-filter... },
 *     "numerator":     { "where": { "breakdown_type": { "in": [...fee names...] } },
 *                        "valueOp": "abs_sum" },
 *     "denominator":   { "where": { "breakdown_type": { "in": ["Capture"] } },
 *                        "valueOp": "abs_sum" },
 *     "multiplier":    100,
 *     "groupByDate":   true                          // also returns per-day series
 *   }
 *
 * valueOp:
 *   - "sum"     — signed sum (preserves negatives, e.g. fees are negative on Checkout exports)
 *   - "abs_sum" — sum of absolute values (gives a positive ratio when fees are stored negative)
 *
 * Rows with currencies absent from fxRates are counted as "unknown currency" in
 * dimensions and excluded from the ratio.
 */
type CurrencyValueOp = 'sum' | 'abs_sum' | 'count';

type CurrencyNormalisedRatioSpec = {
  engine: 'currency_normalised_ratio_v1';
  dataSourceId: string;
  amountField?: string;
  currencyField?: string;
  baseCurrency?: string;
  fxRates: Record<string, number>;
  where?: FilterMap;
  numerator: { where?: FilterMap; valueOp?: CurrencyValueOp };
  denominator: { where?: FilterMap; valueOp?: CurrencyValueOp };
  multiplier?: number;
  groupByDate?: boolean;
  /**
   * Optional dimension columns to group the per-group breakdown by (e.g. ["payment_method"]).
   * When provided, perGroup is keyed by these fields instead of (or in addition to) date.
   */
  groupBy?: string[];
};

/**
 * multi_status_pivot_v1
 *
 * Two-level hierarchical pivot (outer × inner, e.g. payment_gateway × payment_method)
 * producing per-row status-bucket counts, derived rates, and volume shares — the shape
 * used in operations review pivots ("Cancelled / Failed / Refund / Success per gateway").
 *
 *   {
 *     "engine": "multi_status_pivot_v1",
 *     "dataSourceId": "...",
 *     "groupBy": ["payment_gateway", "payment_method"],
 *     "statusField": "order_status",
 *     "statuses": {
 *       "success":       ["success"],
 *       "cancelled":     ["Cancelled"],
 *       "failed":        ["failed"],
 *       "fullRefund":    ["Full Refund"],
 *       "partialRefund": ["Partial Refund"]
 *     },
 *     "rates": {
 *       "successRate":      { "num": ["success"],                       "den": ["named"]   },
 *       "refundRate":       { "num": ["fullRefund", "partialRefund"],    "den": ["success"] },
 *       "cancellationRate": { "num": ["cancelled"],                     "den": ["named"]   }
 *     },
 *     "volumeShares": {
 *       "overall": { "numerator": ["all"],     "denominator": ["all"]     },
 *       "success": { "numerator": ["success"], "denominator": ["success"] }
 *     },
 *     "headlineRate":      "successRate",
 *     "excludeBlankOuter": true
 *   }
 *
 * Counter tokens accepted in num/den/numerator/denominator lists:
 *   - "all"     — count of all rows in scope (including those whose status didn't match any bucket)
 *   - "named"   — count of rows whose status matched any defined bucket (sum of bucket counts)
 *   - "<bucket name>" — count of rows in that specific status bucket
 *
 * Bucket matching is case-insensitive on the trimmed status value.
 */
type StatusCounter = string;

type MultiStatusPivotSpec = {
  engine: 'multi_status_pivot_v1';
  dataSourceId: string;
  groupBy: [string, string];
  statusField: string;
  statuses: Record<string, string[]>;
  rates: Record<string, { num: StatusCounter[]; den: StatusCounter[] }>;
  volumeShares?: Record<string, { numerator: StatusCounter[]; denominator: StatusCounter[] }>;
  multiplier?: number;
  where?: FilterMap;
  excludeBlankOuter?: boolean;
  headlineRate?: string;
};

/**
 * sum_ratio_by_date_v1
 *
 * Per-day (and optional dimension) sum ratio:
 *   rate = (Σ numeratorField) / (Σ denominatorField) * multiplier
 *
 * Used for financial action reports: fee % = sum(acquirer fees) / sum(gross amount) by post date.
 */
type SumRatioByDateSpec = {
  engine: 'sum_ratio_by_date_v1';
  dataSourceId: string;
  numeratorField: string;
  denominatorField: string;
  multiplier?: number;
  valueOp?: 'sum' | 'abs_sum';
  where?: FilterMap;
  /** Extra dimensions grouped with date, e.g. ["payment_gateway"]. */
  groupBy?: string[];
  groupByDate?: boolean;
};

type AnyAggregationSpec =
  | CountRatioSpec
  | CountSpec
  | GroupedCountRatioAvgSpec
  | CurrencyNormalisedRatioSpec
  | MultiStatusPivotSpec
  | SumRatioByDateSpec
  | { engine: string };

function parseAmount(v: unknown): number | null {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const cleaned = v
      .trim()
      .replace(/,/g, '')
      .replace(/[^\d.-]/g, '');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Pick amount from primary column if present on row; else try fallbacks (never treat 0 as missing). */
function pickField(
  data: Record<string, unknown>,
  primary: string,
  fallbacks: string[],
): number | null {
  if (Object.prototype.hasOwnProperty.call(data, primary)) {
    return parseAmount(data[primary]);
  }
  for (const k of fallbacks) {
    if (Object.prototype.hasOwnProperty.call(data, k)) {
      return parseAmount(data[k]);
    }
  }
  return null;
}

function rowMatches(filters: FilterMap | undefined, data: Record<string, unknown>): boolean {
  if (!filters) return true;
  for (const [col, op] of Object.entries(filters)) {
    const raw = data[col];
    if (op.eq !== undefined && String(raw ?? '') !== String(op.eq)) return false;
    if (op.in && !op.in.map(String).includes(String(raw ?? ''))) return false;
    if (op.nin && op.nin.map(String).includes(String(raw ?? ''))) return false;
    if (op.not !== undefined && String(raw ?? '') === String(op.not)) return false;
    if (op.isNotNull && (raw == null || raw === '')) return false;
    if (op.isNull && raw != null && raw !== '') return false;
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (op.gt !== undefined && !(Number.isFinite(num) && num > op.gt)) return false;
    if (op.gte !== undefined && !(Number.isFinite(num) && num >= op.gte)) return false;
    if (op.lt !== undefined && !(Number.isFinite(num) && num < op.lt)) return false;
    if (op.lte !== undefined && !(Number.isFinite(num) && num <= op.lte)) return false;
    if (
      op.contains !== undefined &&
      !String(raw ?? '')
        .toLowerCase()
        .includes(op.contains.toLowerCase())
    ) {
      return false;
    }
  }
  return true;
}

@Injectable()
export class MetricCalculationEngineImpl implements MetricCalculationEngine {
  private readonly log = new Logger(MetricCalculationEngineImpl.name);

  constructor(private readonly prisma: PrismaService) {}

  async compute(definition: MetricDefinition, ctx: MetricCalculationContext) {
    const spec = definition.aggregationJson as AnyAggregationSpec;
    if (!spec || typeof spec !== 'object' || !spec.engine) {
      throw new BadRequestException(
        `MetricDefinition ${definition.id} has no engine in aggregationJson`,
      );
    }

    switch (spec.engine) {
      case 'count_ratio_v1':
        return this.computeCountRatio(spec as CountRatioSpec, ctx);
      case 'count_v1':
        return this.computeCount(spec as CountSpec, ctx);
      case 'grouped_count_ratio_avg_v1':
        return this.computeGroupedCountRatioAvg(spec as GroupedCountRatioAvgSpec, ctx);
      case 'currency_normalised_ratio_v1':
        return this.computeCurrencyNormalisedRatio(spec as CurrencyNormalisedRatioSpec, ctx);
      case 'multi_status_pivot_v1':
        return this.computeMultiStatusPivot(spec as MultiStatusPivotSpec, ctx);
      case 'sum_ratio_by_date_v1':
        return this.computeSumRatioByDate(spec as SumRatioByDateSpec, ctx);
      default:
        throw new BadRequestException(`Unknown engine: ${spec.engine}`);
    }
  }

  private rowWhere(dataSourceId: string, ctx: MetricCalculationContext) {
    const base = {
      dataSourceId,
      ...(ctx.uploadId ? { fileUploadId: ctx.uploadId } : {}),
    };
    if (ctx.uploadId) {
      return {
        ...base,
        OR: [{ eventDate: { gte: ctx.periodStart, lte: ctx.periodEnd } }, { eventDate: null }],
      };
    }
    return {
      ...base,
      eventDate: { gte: ctx.periodStart, lte: ctx.periodEnd },
    };
  }

  private async loadRows(dataSourceId: string, ctx: MetricCalculationContext) {
    const rows = await this.prisma.ingestedRow.findMany({
      where: this.rowWhere(dataSourceId, ctx),
      select: { dataJson: true },
    });
    return rows.map((r) => r.dataJson as Record<string, unknown>);
  }

  private async loadRowsWithDate(dataSourceId: string, ctx: MetricCalculationContext) {
    const rows = await this.prisma.ingestedRow.findMany({
      where: this.rowWhere(dataSourceId, ctx),
      select: { dataJson: true, eventDate: true },
    });
    return rows.map((r) => ({
      data: r.dataJson as Record<string, unknown>,
      eventDate: r.eventDate ?? null,
    }));
  }

  private async computeCountRatio(spec: CountRatioSpec, ctx: MetricCalculationContext) {
    if (!spec.dataSourceId) {
      throw new BadRequestException('count_ratio_v1 requires dataSourceId');
    }
    const rows = await this.loadRows(spec.dataSourceId, ctx);
    const numerator = rows.filter((r) => rowMatches(spec.numerator?.where, r)).length;
    const denominator = spec.denominator?.where
      ? rows.filter((r) => rowMatches(spec.denominator!.where, r)).length
      : rows.length;
    const multiplier = spec.multiplier ?? 1;
    const value = denominator === 0 ? 0 : (numerator / denominator) * multiplier;
    this.log.debug(
      `count_ratio_v1 metric=${spec.dataSourceId} num=${numerator} den=${denominator} value=${value}`,
    );
    return {
      value,
      dimensions: { numerator, denominator, totalRows: rows.length, multiplier },
    };
  }

  private async computeCount(spec: CountSpec, ctx: MetricCalculationContext) {
    if (!spec.dataSourceId) {
      throw new BadRequestException('count_v1 requires dataSourceId');
    }
    const rows = await this.loadRows(spec.dataSourceId, ctx);
    const value = spec.where ? rows.filter((r) => rowMatches(spec.where, r)).length : rows.length;
    return { value, dimensions: { totalRows: rows.length } };
  }

  private async computeGroupedCountRatioAvg(
    spec: GroupedCountRatioAvgSpec,
    ctx: MetricCalculationContext,
  ) {
    if (!spec.dataSourceId) {
      throw new BadRequestException('grouped_count_ratio_avg_v1 requires dataSourceId');
    }
    if (!Array.isArray(spec.groupBy) || spec.groupBy.length === 0) {
      throw new BadRequestException('grouped_count_ratio_avg_v1 requires groupBy[]');
    }

    const allRows = await this.loadRows(spec.dataSourceId, ctx);
    const filtered = spec.where ? allRows.filter((r) => rowMatches(spec.where, r)) : allRows;

    const minDen = spec.minDenominator ?? 1;
    const multiplier = spec.multiplier ?? 1;

    const groups = new Map<string, { key: Record<string, unknown>; num: number; den: number }>();
    for (const row of filtered) {
      const key: Record<string, unknown> = {};
      let blank = false;
      for (const col of spec.groupBy) {
        const v = row[col];
        if (v == null || v === '') blank = true;
        key[col] = v ?? '';
      }
      if (blank && spec.excludeBlankGroupKeys) continue;

      const keyStr = JSON.stringify(key);
      let g = groups.get(keyStr);
      if (!g) {
        g = { key, num: 0, den: 0 };
        groups.set(keyStr, g);
      }
      const inDen = spec.denominator?.where ? rowMatches(spec.denominator.where, row) : true;
      const inNum = inDen && rowMatches(spec.numerator?.where, row);
      if (inDen) g.den += 1;
      if (inNum) g.num += 1;
    }

    const perGroup: Array<{
      key: Record<string, unknown>;
      num: number;
      den: number;
      rate: number;
    }> = [];
    let sum = 0;
    let counted = 0;
    for (const g of groups.values()) {
      if (g.den < minDen) continue;
      const rate = (g.num / g.den) * multiplier;
      perGroup.push({ ...g, rate });
      sum += rate;
      counted += 1;
    }

    const value = counted === 0 ? 0 : sum / counted;
    perGroup.sort((a, b) => b.den - a.den);

    this.log.debug(
      `grouped_count_ratio_avg_v1 ds=${spec.dataSourceId} groupBy=${spec.groupBy.join(',')} groups=${counted} value=${value}`,
    );

    return {
      value,
      dimensions: {
        groupBy: spec.groupBy,
        groupsConsidered: groups.size,
        groupsCounted: counted,
        groupsExcludedSmall: groups.size - counted,
        rowsAfterFilter: filtered.length,
        totalRows: allRows.length,
        multiplier,
        minDenominator: minDen,
        perGroup: perGroup.slice(0, 50),
      },
    };
  }

  private async computeCurrencyNormalisedRatio(
    spec: CurrencyNormalisedRatioSpec,
    ctx: MetricCalculationContext,
  ) {
    if (!spec.dataSourceId) {
      throw new BadRequestException('currency_normalised_ratio_v1 requires dataSourceId');
    }
    if (!spec.fxRates || typeof spec.fxRates !== 'object') {
      throw new BadRequestException('currency_normalised_ratio_v1 requires fxRates map');
    }

    const amountField = spec.amountField ?? 'holding_currency_amount';
    const currencyField = spec.currencyField ?? 'holding_currency';
    const baseCurrency = spec.baseCurrency ?? 'BASE';
    const numOp: CurrencyValueOp = spec.numerator?.valueOp ?? 'abs_sum';
    const denOp: CurrencyValueOp = spec.denominator?.valueOp ?? 'abs_sum';
    const multiplier = spec.multiplier ?? 1;
    const groupByDims =
      Array.isArray(spec.groupBy) && spec.groupBy.length > 0 ? spec.groupBy : null;
    // groupByDate defaults true ONLY if no dimension grouping was requested.
    const groupByDate = groupByDims ? !!spec.groupByDate : spec.groupByDate !== false;

    const allRows = await this.loadRowsWithDate(spec.dataSourceId, ctx);
    const filtered = spec.where ? allRows.filter((r) => rowMatches(spec.where, r.data)) : allRows;

    /** apply: 'count' contributes 1 per matching row; sum/abs_sum contribute the converted amount. */
    const contribution = (converted: number, op: CurrencyValueOp) => {
      if (op === 'count') return 1;
      if (op === 'abs_sum') return Math.abs(converted);
      return converted;
    };

    type Bucket = { num: number; den: number; numCount: number; denCount: number };
    const newBucket = (): Bucket => ({ num: 0, den: 0, numCount: 0, denCount: 0 });

    const totals = newBucket();
    const perDate = new Map<string, Bucket>();
    const perDimension = new Map<string, { key: Record<string, string>; bucket: Bucket }>();
    const byCurrency = new Map<string, { num: number; den: number }>();
    let unknownCurrencyRows = 0;
    let unparsableAmountRows = 0;

    for (const r of filtered) {
      const cur = String(r.data[currencyField] ?? '');
      const rate = spec.fxRates[cur];
      if (rate == null) {
        unknownCurrencyRows += 1;
        continue;
      }
      const raw = r.data[amountField];
      const numAmt = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(numAmt)) {
        unparsableAmountRows += 1;
        continue;
      }
      const converted = numAmt * rate;
      const inNum = rowMatches(spec.numerator?.where, r.data);
      const inDen = rowMatches(spec.denominator?.where, r.data);

      const bumpBucket = (b: Bucket) => {
        if (inNum) {
          b.num += contribution(converted, numOp);
          b.numCount += 1;
        }
        if (inDen) {
          b.den += contribution(converted, denOp);
          b.denCount += 1;
        }
      };

      bumpBucket(totals);

      if (inNum || inDen) {
        const cc = byCurrency.get(cur) ?? { num: 0, den: 0 };
        if (inNum) cc.num += contribution(converted, numOp);
        if (inDen) cc.den += contribution(converted, denOp);
        byCurrency.set(cur, cc);
      }

      if (groupByDate && r.eventDate && (inNum || inDen)) {
        const dateKey = r.eventDate.toISOString().slice(0, 10);
        let b = perDate.get(dateKey);
        if (!b) {
          b = newBucket();
          perDate.set(dateKey, b);
        }
        bumpBucket(b);
      }

      if (groupByDims && (inNum || inDen)) {
        const dimKey: Record<string, string> = {};
        for (const f of groupByDims) {
          const v = r.data[f];
          dimKey[f] = v == null || v === '' ? '(unknown)' : String(v);
        }
        const k = JSON.stringify(dimKey);
        let entry = perDimension.get(k);
        if (!entry) {
          entry = { key: dimKey, bucket: newBucket() };
          perDimension.set(k, entry);
        }
        bumpBucket(entry.bucket);
      }
    }

    const value = totals.den === 0 ? 0 : (totals.num / totals.den) * multiplier;

    const perGroupFromDate = Array.from(perDate.entries())
      .map(([date, v]) => ({
        key: { date },
        num: v.numCount,
        den: v.denCount,
        rate: v.den === 0 ? 0 : (v.num / v.den) * multiplier,
        numerator: v.num,
        denominator: v.den,
      }))
      .sort((a, b) => a.key.date.localeCompare(b.key.date));

    const perGroupFromDims = Array.from(perDimension.values())
      .map((e) => ({
        key: e.key,
        num: e.bucket.numCount,
        den: e.bucket.denCount,
        rate: e.bucket.den === 0 ? 0 : (e.bucket.num / e.bucket.den) * multiplier,
        numerator: e.bucket.num,
        denominator: e.bucket.den,
      }))
      .sort((a, b) => b.denominator - a.denominator);

    // Prefer dimension-based grouping when configured; otherwise fall back to date grouping.
    const perGroup = groupByDims ? perGroupFromDims : perGroupFromDate;

    const byCurrencyArr = Array.from(byCurrency.entries())
      .map(([currency, v]) => ({
        key: { currency },
        num: 0,
        den: 0,
        rate: v.den === 0 ? 0 : (v.num / v.den) * multiplier,
        numerator: v.num,
        denominator: v.den,
      }))
      .sort((a, b) => b.denominator - a.denominator);

    this.log.debug(
      `currency_normalised_ratio_v1 ds=${spec.dataSourceId} num=${totals.num} den=${totals.den} value=${value}`,
    );

    return {
      value,
      dimensions: {
        baseCurrency,
        amountField,
        currencyField,
        fxRates: spec.fxRates,
        multiplier,
        numeratorTotal: totals.num,
        denominatorTotal: totals.den,
        numeratorRowCount: totals.numCount,
        denominatorRowCount: totals.denCount,
        rowsAfterFilter: filtered.length,
        totalRows: allRows.length,
        unknownCurrencyRows,
        unparsableAmountRows,
        groupBy: groupByDims ?? undefined,
        perGroup,
        byCurrency: byCurrencyArr,
      },
    };
  }

  private async computeSumRatioByDate(spec: SumRatioByDateSpec, ctx: MetricCalculationContext) {
    if (!spec.dataSourceId) {
      throw new BadRequestException('sum_ratio_by_date_v1 requires dataSourceId');
    }
    if (!spec.numeratorField || !spec.denominatorField) {
      throw new BadRequestException(
        'sum_ratio_by_date_v1 requires numeratorField and denominatorField',
      );
    }

    const numField = spec.numeratorField;
    const denField = spec.denominatorField;
    const numFallbacks = ['acquirer_fee', 'acquirer_f', 'acquirer_fees', 'acquirer_fess'];
    const denFallbacks = ['gross_amount', 'gross_amo', 'gross_amo_1', 'gross_amo_2'];
    const multiplier = spec.multiplier ?? 100;
    const valueOp = spec.valueOp ?? 'sum';
    const groupByDims = Array.isArray(spec.groupBy) && spec.groupBy.length > 0 ? spec.groupBy : [];
    const groupByDate = spec.groupByDate !== false;

    const contribute = (n: number) => (valueOp === 'abs_sum' ? Math.abs(n) : n);

    const allRows = await this.loadRowsWithDate(spec.dataSourceId, ctx);
    const filtered = spec.where ? allRows.filter((r) => rowMatches(spec.where, r.data)) : allRows;

    type Bucket = { num: number; den: number; rowCount: number };
    const newBucket = (): Bucket => ({ num: 0, den: 0, rowCount: 0 });
    const totals = newBucket();
    const perGroupMap = new Map<string, { key: Record<string, string>; bucket: Bucket }>();
    let skippedRows = 0;

    const groupKeyFor = (r: { data: Record<string, unknown>; eventDate: Date | null }) => {
      const key: Record<string, string> = {};
      if (groupByDate && r.eventDate) {
        key.date = r.eventDate.toISOString().slice(0, 10);
      }
      for (const f of groupByDims) {
        const v = r.data[f];
        key[f] = v == null || v === '' ? '(unknown)' : String(v).trim();
      }
      if (!key.date && groupByDate) return null;
      return JSON.stringify(key);
    };

    for (const r of filtered) {
      const numAmt = pickField(r.data, numField, numFallbacks);
      const denAmt = pickField(r.data, denField, denFallbacks);
      if (numAmt == null && denAmt == null) {
        skippedRows += 1;
        continue;
      }
      const num = numAmt != null ? contribute(numAmt) : 0;
      const den = denAmt != null ? contribute(denAmt) : 0;
      totals.num += num;
      totals.den += den;
      totals.rowCount += 1;

      const gk = groupKeyFor(r);
      if (gk) {
        let entry = perGroupMap.get(gk);
        if (!entry) {
          const parsed = JSON.parse(gk) as Record<string, string>;
          entry = { key: parsed, bucket: newBucket() };
          perGroupMap.set(gk, entry);
        }
        entry.bucket.num += num;
        entry.bucket.den += den;
        entry.bucket.rowCount += 1;
      }
    }

    const value = totals.den === 0 ? 0 : (totals.num / totals.den) * multiplier;

    const perGroup = Array.from(perGroupMap.values())
      .map((e) => ({
        key: e.key,
        numerator: e.bucket.num,
        denominator: e.bucket.den,
        rowCount: e.bucket.rowCount,
        rate: e.bucket.den === 0 ? 0 : (e.bucket.num / e.bucket.den) * multiplier,
      }))
      .sort((a, b) => {
        const da = a.key.date ?? '';
        const db = b.key.date ?? '';
        if (da !== db) return da.localeCompare(db);
        const ga = a.key.payment_gateway ?? '';
        const gb = b.key.payment_gateway ?? '';
        return ga.localeCompare(gb);
      });

    this.log.debug(
      `sum_ratio_by_date_v1 ds=${spec.dataSourceId} num=${totals.num} den=${totals.den} value=${value} groups=${perGroup.length}`,
    );

    return {
      value,
      dimensions: {
        engine: 'sum_ratio_by_date_v1',
        numeratorField: numField,
        denominatorField: denField,
        multiplier,
        valueOp,
        numeratorTotal: totals.num,
        denominatorTotal: totals.den,
        rowsAfterFilter: filtered.length,
        skippedRows,
        groupBy: groupByDims.length ? groupByDims : undefined,
        perGroup,
      },
    };
  }

  private async computeMultiStatusPivot(spec: MultiStatusPivotSpec, ctx: MetricCalculationContext) {
    if (!spec.dataSourceId) {
      throw new BadRequestException('multi_status_pivot_v1 requires dataSourceId');
    }
    if (!Array.isArray(spec.groupBy) || spec.groupBy.length !== 2) {
      throw new BadRequestException('multi_status_pivot_v1 requires groupBy=[outer,inner]');
    }
    if (!spec.statusField) {
      throw new BadRequestException('multi_status_pivot_v1 requires statusField');
    }
    if (!spec.statuses || typeof spec.statuses !== 'object') {
      throw new BadRequestException('multi_status_pivot_v1 requires statuses map');
    }

    const [outerKey, innerKey] = spec.groupBy;
    const multiplier = spec.multiplier ?? 100;
    const excludeBlankOuter = spec.excludeBlankOuter !== false;
    const bucketNames = Object.keys(spec.statuses);

    // Status -> bucket name (lowercase, trimmed)
    const bucketByStatus = new Map<string, string>();
    for (const [bucket, vals] of Object.entries(spec.statuses)) {
      for (const v of vals) bucketByStatus.set(String(v).trim().toLowerCase(), bucket);
    }

    type Counters = { bucket: Record<string, number>; named: number; all: number };
    const newCounters = (): Counters => ({
      bucket: Object.fromEntries(bucketNames.map((b) => [b, 0])),
      named: 0,
      all: 0,
    });

    const allRows = await this.loadRows(spec.dataSourceId, ctx);
    const filtered = spec.where ? allRows.filter((r) => rowMatches(spec.where, r)) : allRows;

    const global = newCounters();
    const byOuter = new Map<string, Counters>();
    const byOuterInner = new Map<string, { outer: string; inner: string; counters: Counters }>();

    for (const r of filtered) {
      const statusVal = String(r[spec.statusField] ?? '')
        .trim()
        .toLowerCase();
      const bucket = bucketByStatus.get(statusVal);

      global.all += 1;
      if (bucket) {
        global.bucket[bucket] += 1;
        global.named += 1;
      }

      const outerVal = String(r[outerKey] ?? '').trim();
      if (excludeBlankOuter && outerVal === '') continue;

      let oc = byOuter.get(outerVal);
      if (!oc) {
        oc = newCounters();
        byOuter.set(outerVal, oc);
      }
      oc.all += 1;
      if (bucket) {
        oc.bucket[bucket] += 1;
        oc.named += 1;
      }

      const innerVal = String(r[innerKey] ?? '').trim();
      const oiKey = `${outerVal}\u0000${innerVal}`;
      let oi = byOuterInner.get(oiKey);
      if (!oi) {
        oi = { outer: outerVal, inner: innerVal, counters: newCounters() };
        byOuterInner.set(oiKey, oi);
      }
      oi.counters.all += 1;
      if (bucket) {
        oi.counters.bucket[bucket] += 1;
        oi.counters.named += 1;
      }
    }

    const sumCounters = (tokens: StatusCounter[], c: Counters) =>
      tokens.reduce((acc, t) => {
        if (t === 'all') return acc + c.all;
        if (t === 'named') return acc + c.named;
        return acc + (c.bucket[t] ?? 0);
      }, 0);

    const computeRate = (
      def: { num: StatusCounter[]; den: StatusCounter[] },
      c: Counters,
    ): number => {
      const n = sumCounters(def.num, c);
      const d = sumCounters(def.den, c);
      return d === 0 ? 0 : (n / d) * multiplier;
    };

    const computeShare = (
      def: { numerator: StatusCounter[]; denominator: StatusCounter[] },
      row: Counters,
    ): number => {
      const n = sumCounters(def.numerator, row);
      const d = sumCounters(def.denominator, global);
      return d === 0 ? 0 : (n / d) * multiplier;
    };

    type PivotRow = {
      key: Record<string, string>;
      level: 'gateway' | 'method';
      counts: Record<string, number>;
      total: number;
      totalAll: number;
      rates: Record<string, number>;
      volume: Record<string, number>;
    };

    const buildRow = (
      level: 'gateway' | 'method',
      outer: string,
      inner: string | null,
      counters: Counters,
    ): PivotRow => {
      const rates: Record<string, number> = {};
      for (const [name, def] of Object.entries(spec.rates))
        rates[name] = computeRate(def, counters);
      const volume: Record<string, number> = {};
      for (const [name, def] of Object.entries(spec.volumeShares ?? {})) {
        volume[name] = computeShare(def, counters);
      }
      const key: Record<string, string> = { [outerKey]: outer || '(unknown)' };
      if (inner != null) key[innerKey] = inner || '(unknown)';
      return {
        key,
        level,
        counts: { ...counters.bucket },
        total: counters.named,
        totalAll: counters.all,
        rates,
        volume,
      };
    };

    const sortedOuters = Array.from(byOuter.entries()).sort(
      (a, b) => b[1].named - a[1].named || b[1].all - a[1].all,
    );

    const perGroup: PivotRow[] = [];
    for (const [outerVal, oc] of sortedOuters) {
      perGroup.push(buildRow('gateway', outerVal, null, oc));
      const methods = Array.from(byOuterInner.values())
        .filter((x) => x.outer === outerVal)
        .sort((a, b) => b.counters.named - a.counters.named || b.counters.all - a.counters.all);
      for (const m of methods) perGroup.push(buildRow('method', m.outer, m.inner, m.counters));
    }

    const headlineRate = spec.headlineRate ?? Object.keys(spec.rates)[0];
    const headlineDef = headlineRate ? spec.rates[headlineRate] : undefined;
    const value = headlineDef ? computeRate(headlineDef, global) : 0;

    this.log.debug(
      `multi_status_pivot_v1 ds=${spec.dataSourceId} groups=${perGroup.length} value=${value}`,
    );

    return {
      value,
      dimensions: {
        engine: 'multi_status_pivot_v1',
        groupBy: spec.groupBy,
        statusField: spec.statusField,
        statuses: bucketNames,
        rates: Object.keys(spec.rates),
        volumeShares: Object.keys(spec.volumeShares ?? {}),
        multiplier,
        headlineRate,
        global: { all: global.all, named: global.named, buckets: global.bucket },
        rowsAfterFilter: filtered.length,
        totalRows: allRows.length,
        perGroup,
      },
    };
  }
}

/** @deprecated kept for backward import compat; use MetricCalculationEngineImpl. */
@Injectable()
export class StubMetricCalculationEngine extends MetricCalculationEngineImpl {}
