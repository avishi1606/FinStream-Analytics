'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import {
  downloadPaymentPerformanceHtml,
  type PaymentPerformancePivotRow,
} from '@/lib/payment-performance-export';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type GlobalCounts = { all: number; named: number; buckets: Record<string, number> };

type PivotResult = {
  id: string;
  value: number;
  periodStart: string;
  periodEnd: string;
  dimensionsJson: {
    perGroup: PaymentPerformancePivotRow[];
    global: GlobalCounts;
    multiplier?: number;
  };
};

const fmtInt = (n?: number) => (n == null || n === 0 ? '' : n.toLocaleString());
const fmtPct = (n?: number) => (n == null ? '' : n.toFixed(2));
const fmtVol = (n?: number) => (n == null ? '' : n.toFixed(2));

/** Heat scale where higher = better (green). */
function goodHigh(n?: number): string {
  if (n == null) return '';
  if (n >= 70) return 'text-emerald-300 font-semibold';
  if (n >= 50) return 'text-emerald-400';
  if (n >= 35) return 'text-amber-300';
  return 'text-rose-400 font-semibold';
}

/** Heat scale where higher = worse (red). */
function goodLow(n?: number): string {
  if (n == null) return '';
  if (n >= 60) return 'text-rose-400 font-semibold';
  if (n >= 35) return 'text-rose-300';
  if (n >= 10) return 'text-amber-300';
  return 'text-emerald-400';
}

/** Volume share scale — bigger gets more saturation, neutral palette. */
function volumeTone(n?: number): string {
  if (n == null) return '';
  if (n >= 30) return 'text-violet-300 font-semibold';
  if (n >= 10) return 'text-violet-200';
  if (n >= 1) return 'text-foreground';
  return 'text-muted-foreground';
}

export function PaymentPerformanceTable() {
  const [filter, setFilter] = useState('');

  const q = useQuery({
    queryKey: ['payment-performance'],
    queryFn: async () => {
      const res = await apiClient.get<PivotResult[]>(
        '/metrics/by-key/payment_performance_matrix/results',
      );
      return res.data?.[0] ?? null;
    },
  });

  const rows = q.data?.dimensionsJson.perGroup ?? [];
  const global = q.data?.dimensionsJson.global;

  const filtered = useMemo(() => {
    const f = filter.trim().toLowerCase();
    if (!f) return rows;
    const matched = new Set<string>();
    for (const r of rows) {
      const gw = (r.key.payment_gateway ?? '').toLowerCase();
      const pm = (r.key.payment_method ?? '').toLowerCase();
      if (gw.includes(f) || pm.includes(f)) matched.add(gw);
    }
    return rows.filter((r) => matched.has((r.key.payment_gateway ?? '').toLowerCase()));
  }, [rows, filter]);

  const cardClasses =
    'ring-1 ring-indigo-500/15 bg-gradient-to-br from-indigo-500/[0.05] via-violet-500/[0.03] to-transparent';

  if (q.isLoading) {
    return (
      <Card className={cardClasses}>
        <CardHeader>
          <CardTitle>Payment Performance</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Loading…</p>
        </CardContent>
      </Card>
    );
  }
  if (q.error || !q.data) {
    return (
      <Card className={cardClasses}>
        <CardHeader>
          <CardTitle>Payment Performance</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            No results yet. Compute the <code>payment_performance_matrix</code> metric for a date
            range.
          </p>
        </CardContent>
      </Card>
    );
  }

  const periodLabel = `${new Date(q.data.periodStart).toLocaleDateString()} – ${new Date(q.data.periodEnd).toLocaleDateString()}`;

  return (
    <Card className={cardClasses}>
      <CardHeader className="flex-row items-end justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-indigo-400 to-fuchsia-400" />
            Payment Performance — by Gateway × Method
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1.5">
            <span className="text-foreground/80">Period:</span> {periodLabel}
            {global && (
              <>
                {' '}
                · <span className="text-foreground/80">Global rows:</span>{' '}
                {global.all.toLocaleString()} ({global.named.toLocaleString()} in named buckets)
              </>
            )}{' '}
            · <span className="text-foreground/80">Headline success rate:</span>{' '}
            <span className="font-semibold text-emerald-300">{q.data.value.toFixed(2)}%</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Input
            placeholder="Filter PG or PM…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-8 w-56"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 whitespace-nowrap"
            onClick={() =>
              downloadPaymentPerformanceHtml({
                periodStart: q.data!.periodStart,
                periodEnd: q.data!.periodEnd,
                headlineSuccessRate: q.data!.value,
                global: q.data!.dimensionsJson.global,
                rows,
              })
            }
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            Download HTML
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-lg border border-border/60 shadow-sm">
          <table className="w-full text-xs">
            <thead className="bg-gradient-to-r from-indigo-500/15 via-violet-500/10 to-fuchsia-500/10 text-left text-[11px] uppercase tracking-wider text-foreground/85">
              <tr>
                <th className="sticky left-0 z-10 bg-indigo-500/15 px-3 py-2.5 backdrop-blur">
                  PG &amp; PM
                </th>
                <th className="px-3 py-2.5 text-right">
                  <span className="text-rose-300">Cancelled</span>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <span className="text-rose-200">Failed</span>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <span className="text-amber-200">Full Refund</span>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <span className="text-amber-200">Partial Refund</span>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <span className="text-emerald-300">Success</span>
                </th>
                <th className="px-3 py-2.5 text-right text-foreground/90">Grand Total</th>
                <th className="px-3 py-2.5 text-right">Success Rate</th>
                <th className="px-3 py-2.5 text-right">Refund Rate</th>
                <th className="px-3 py-2.5 text-right">Cancellation Rate</th>
                <th className="px-3 py-2.5 text-right">
                  <span className="text-violet-200">Volume — Overall</span>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <span className="text-violet-200">Volume — Success</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r, i) => {
                const isGw = r.level === 'gateway';
                const label = isGw
                  ? (r.key.payment_gateway ?? '(unknown)')
                  : (r.key.payment_method ?? '(unknown)');
                if (isGw) {
                  return (
                    <tr
                      key={i}
                      className="border-t border-indigo-500/30 bg-gradient-to-r from-indigo-500/25 via-violet-500/15 to-fuchsia-500/10 font-semibold uppercase tracking-wide text-foreground"
                    >
                      <td className="sticky left-0 z-10 bg-gradient-to-r from-indigo-500/30 via-violet-500/20 to-violet-500/10 px-3 py-2 backdrop-blur">
                        {label}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-rose-200">
                        {fmtInt(r.counts.cancelled)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-rose-200">
                        {fmtInt(r.counts.failed)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-amber-200">
                        {fmtInt(r.counts.fullRefund)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-amber-200">
                        {fmtInt(r.counts.partialRefund)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-emerald-200">
                        {fmtInt(r.counts.success)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {r.total.toLocaleString()}
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2 text-right tabular-nums',
                          goodHigh(r.rates.successRate),
                        )}
                      >
                        {fmtPct(r.rates.successRate)}
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2 text-right tabular-nums',
                          goodLow(r.rates.refundRate),
                        )}
                      >
                        {fmtPct(r.rates.refundRate)}
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2 text-right tabular-nums',
                          goodLow(r.rates.cancellationRate),
                        )}
                      >
                        {fmtPct(r.rates.cancellationRate)}
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2 text-right tabular-nums',
                          volumeTone(r.volume.overall),
                        )}
                      >
                        {fmtVol(r.volume.overall)}
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2 text-right tabular-nums',
                          volumeTone(r.volume.success),
                        )}
                      >
                        {fmtVol(r.volume.success)}
                      </td>
                    </tr>
                  );
                }
                return (
                  <tr
                    key={i}
                    className="group border-t border-border/40 even:bg-white/[0.015] hover:bg-indigo-500/[0.06] transition-colors"
                  >
                    <td className="sticky left-0 z-10 bg-background/90 px-3 py-1.5 pl-7 backdrop-blur text-foreground/80 group-hover:bg-indigo-500/[0.08]">
                      {label}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums bg-rose-500/[0.04] text-rose-300/90">
                      {fmtInt(r.counts.cancelled)}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums bg-rose-500/[0.04] text-rose-300/90">
                      {fmtInt(r.counts.failed)}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums bg-amber-500/[0.04] text-amber-200/90">
                      {fmtInt(r.counts.fullRefund)}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums bg-amber-500/[0.04] text-amber-200/90">
                      {fmtInt(r.counts.partialRefund)}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums bg-emerald-500/[0.05] text-emerald-200">
                      {fmtInt(r.counts.success)}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums font-medium text-foreground/90">
                      {r.total.toLocaleString()}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-1.5 text-right tabular-nums',
                        goodHigh(r.rates.successRate),
                      )}
                    >
                      {fmtPct(r.rates.successRate)}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-1.5 text-right tabular-nums',
                        goodLow(r.rates.refundRate),
                      )}
                    >
                      {fmtPct(r.rates.refundRate)}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-1.5 text-right tabular-nums',
                        goodLow(r.rates.cancellationRate),
                      )}
                    >
                      {fmtPct(r.rates.cancellationRate)}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-1.5 text-right tabular-nums',
                        volumeTone(r.volume.overall),
                      )}
                    >
                      {fmtVol(r.volume.overall)}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-1.5 text-right tabular-nums',
                        volumeTone(r.volume.success),
                      )}
                    >
                      {fmtVol(r.volume.success)}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-3 py-6 text-center text-sm text-muted-foreground">
                    No rows match &quot;{filter}&quot;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground/70">Legend:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-3 rounded-sm bg-emerald-500/60" /> Success
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-3 rounded-sm bg-rose-500/60" /> Cancelled / Failed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-3 rounded-sm bg-amber-500/60" /> Refunds
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-3 rounded-sm bg-violet-500/60" /> Volume share
          </span>
          <span className="ml-auto">
            Rate cells use a heatmap: green good, amber warn, red bad.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
