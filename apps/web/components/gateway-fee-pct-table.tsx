'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import {
  PAYMENT_GATEWAYS,
  type PaymentGatewayId,
  formatPostDateDdMmYy,
  gatewayMatchesRow,
} from '@/lib/gateways';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type FeeRow = {
  key: { date?: string; payment_gateway?: string };
  numerator: number;
  denominator: number;
  rate: number;
  rowCount?: number;
};

type FeeResult = {
  id: string;
  value: number;
  periodStart: string;
  periodEnd: string;
  dimensionsJson: {
    perGroup?: FeeRow[];
    numeratorTotal?: number;
    denominatorTotal?: number;
  };
};

const fmtMoney = (n: number) =>
  n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Fee % from signed sums; display absolute % when fees are negative (matches Excel-style reading). */
const fmtFeePct = (rate: number) => {
  const display = rate < 0 ? Math.abs(rate) : rate;
  return display.toFixed(2);
};

export function GatewayFeePctTable() {
  const [gateway, setGateway] = useState<PaymentGatewayId>('payabl');

  const q = useQuery({
    queryKey: ['gateway-fee-pct'],
    queryFn: async () => {
      const res = await apiClient.get<FeeResult[]>('/metrics/by-key/gateway_fee_pct_daily/results');
      return res.data?.[0] ?? null;
    },
  });

  const rows = useMemo(() => {
    const perGroup = q.data?.dimensionsJson?.perGroup ?? [];
    return perGroup
      .filter((r) => r.key.date && gatewayMatchesRow(gateway, r.key.payment_gateway ?? ''))
      .sort((a, b) => (a.key.date ?? '').localeCompare(b.key.date ?? ''));
  }, [q.data, gateway]);

  const headline = useMemo(() => {
    if (rows.length === 0) return null;
    const num = rows.reduce((s, r) => s + r.numerator, 0);
    const den = rows.reduce((s, r) => s + r.denominator, 0);
    return den === 0 ? 0 : (num / den) * 100;
  }, [rows]);

  const periodLabel = q.data
    ? `${new Date(q.data.periodStart).toLocaleDateString()} – ${new Date(q.data.periodEnd).toLocaleDateString()}`
    : null;

  const cardClasses =
    'ring-1 ring-amber-500/15 bg-gradient-to-br from-amber-500/[0.05] via-orange-500/[0.03] to-transparent';

  if (q.isLoading) {
    return (
      <Card className={cardClasses}>
        <CardHeader>
          <CardTitle>Gateway fee %</CardTitle>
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
          <CardTitle>Gateway fee %</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            No results yet. Upload a <strong>Financial Action Report</strong> per gateway on the
            Uploads page, select that source, then click <strong>Run</strong> on the dashboard to
            refresh totals (signed gross amounts, not absolute values).
          </p>
        </CardContent>
      </Card>
    );
  }

  const gwLabel = PAYMENT_GATEWAYS.find((g) => g.id === gateway)?.label ?? gateway;

  return (
    <Card className={cardClasses}>
      <CardHeader className="flex-row flex-wrap items-end justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-amber-400 to-orange-400" />
            Gateway fee % — {gwLabel}
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1.5">
            {periodLabel && (
              <>
                <span className="text-foreground/80">Period:</span> {periodLabel}
                {' · '}
              </>
            )}
            <span className="text-foreground/80">Formula:</span> Σ acquirer fees ÷ Σ gross amount
            {headline != null && (
              <>
                {' '}
                · <span className="text-foreground/80">Period fee %:</span>{' '}
                <span className="font-semibold text-amber-300">{fmtFeePct(headline)}%</span>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PAYMENT_GATEWAYS.map((g) => (
            <Button
              key={g.id}
              type="button"
              size="sm"
              variant={gateway === g.id ? 'default' : 'outline'}
              className={cn(
                'h-8',
                gateway === g.id && 'bg-amber-600 hover:bg-amber-600/90 text-white',
              )}
              onClick={() => setGateway(g.id)}
            >
              {g.label}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-lg border border-border/60 shadow-sm">
          <table className="w-full text-xs">
            <thead className="bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/10 text-left text-[11px] uppercase tracking-wider text-foreground/85">
              <tr>
                <th className="px-3 py-2.5">Post date</th>
                <th className="px-3 py-2.5 text-right">Sum acquirer fees</th>
                <th className="px-3 py-2.5 text-right">Sum gross amount</th>
                <th className="px-3 py-2.5 text-right">Fee %</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.key.date}
                  className="border-t border-border/40 even:bg-white/[0.015] hover:bg-amber-500/[0.06]"
                >
                  <td className="px-3 py-2 tabular-nums font-medium">
                    {formatPostDateDdMmYy(r.key.date!)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-rose-200/90">
                    {fmtMoney(r.numerator)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtMoney(r.denominator)}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-semibold text-amber-300">
                    {fmtFeePct(r.rate)}%
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-sm text-muted-foreground">
                    No rows for {gwLabel}. Upload a financial action report tagged with this
                    gateway, then run metrics.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
