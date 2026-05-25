'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { KpiCard, type KpiAccent } from '@/components/kpi-card';
import { TrendChart } from '@/components/trend-chart';
import { DataPeriodPicker } from '@/components/data-period-picker';
import { DataView } from '@/components/data-view';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PaymentPerformanceTable } from '@/components/payment-performance-table';
import { GatewayFeePctTable } from '@/components/gateway-fee-pct-table';

type DashboardSummary = {
  metrics: Array<{
    id: string;
    metricKey: string;
    outputUnit: string;
    methodology: { title: string; metricKey: string };
    results: Array<{ value: number; periodStart: string; periodEnd: string }>;
  }>;
  recentUploads: Array<{
    id: string;
    originalName: string;
    status: string;
    createdAt: string;
    dataSource: { name: string };
  }>;
  recentInsights: Array<{ id: string; summary: string; createdAt: string }>;
};

const placeholderTrend = Array.from({ length: 14 }, (_, i) => ({
  label: `D-${13 - i}`,
  value: 0,
}));

/** Stable accent assignment per metric so colors don't reshuffle on reload. */
const ACCENT_BY_KEY: Record<string, KpiAccent> = {
  order_success_rate: 'emerald',
  order_success_rate_avg_per_gateway: 'cyan',
  approval_rate_by_geo: 'violet',
  checkout_fee_pct_daily: 'amber',
  checkout_avg_cost_by_method: 'sky',
};
const FALLBACK_ACCENTS: KpiAccent[] = [
  'emerald',
  'cyan',
  'violet',
  'amber',
  'sky',
  'rose',
  'indigo',
];

const STATUS_ACCENT: Record<string, string> = {
  PARSED: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/20',
  COMPLETED: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/20',
  FAILED: 'bg-rose-500/15 text-rose-300 ring-rose-500/20',
  PARSING: 'bg-amber-500/15 text-amber-300 ring-amber-500/20',
  PENDING: 'bg-muted-foreground/10 text-muted-foreground ring-muted-foreground/20',
};

export default function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: async () => {
      const res = await apiClient.get<DashboardSummary>('/dashboard/summary');
      return res.data;
    },
  });

  return (
    <div className="relative space-y-6">
      {/* Ambient gradient backdrop — softens the flat dark canvas without competing with content. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-8 -z-10 h-72 bg-[radial-gradient(80%_60%_at_50%_0%,rgba(99,102,241,0.18),transparent_60%),radial-gradient(60%_40%_at_85%_10%,rgba(217,70,239,0.12),transparent_60%)]"
      />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-indigo-300 via-violet-200 to-fuchsia-300 bg-clip-text text-transparent">
            Operations Dashboard
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live KPIs sourced from your latest uploads and Analysis Lab definitions.
          </p>
        </div>
      </div>

      <DataPeriodPicker />

      <DataView
        isLoading={isLoading}
        error={error}
        data={data}
        empty="No metrics configured yet. Create a methodology in the Analysis Lab to get started."
      >
        {(d) => {
          const headlineMetrics = d.metrics
            .filter(
              (m) =>
                m.metricKey !== 'payment_performance_matrix' &&
                m.metricKey !== 'gateway_fee_pct_daily',
            )
            .slice(0, 4);
          return (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                {headlineMetrics.map((m, idx) => {
                  const r = m.results[0];
                  const period = r
                    ? `${r.periodStart.slice(0, 10)} → ${r.periodEnd.slice(0, 10)}`
                    : 'No result yet — run analysis above';
                  return (
                    <KpiCard
                      key={m.id}
                      title={m.methodology?.title ?? m.metricKey}
                      value={r ? r.value.toFixed(2) : '—'}
                      delta={period}
                      hint={m.outputUnit}
                      accent={
                        ACCENT_BY_KEY[m.metricKey] ??
                        FALLBACK_ACCENTS[idx % FALLBACK_ACCENTS.length]
                      }
                    />
                  );
                })}
                {headlineMetrics.length === 0 && (
                  <KpiCard
                    title="No metrics yet"
                    value="—"
                    hint="Create one in Analysis Lab"
                    accent="indigo"
                  />
                )}
              </div>

              <PaymentPerformanceTable />

              <GatewayFeePctTable />

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <Card className="lg:col-span-2 ring-1 ring-indigo-500/10 bg-gradient-to-br from-indigo-500/[0.04] to-transparent">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <span className="inline-block h-2 w-2 rounded-full bg-indigo-400" />
                      Trend
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <TrendChart data={placeholderTrend} />
                  </CardContent>
                </Card>
                <Card className="ring-1 ring-cyan-500/10 bg-gradient-to-br from-cyan-500/[0.04] to-transparent">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <span className="inline-block h-2 w-2 rounded-full bg-cyan-400" />
                      Recent uploads
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {d.recentUploads.length === 0 && (
                      <p className="text-muted-foreground">No uploads yet.</p>
                    )}
                    {d.recentUploads.map((u) => (
                      <div key={u.id} className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium truncate">{u.originalName}</div>
                          <div className="text-xs text-muted-foreground">{u.dataSource.name}</div>
                        </div>
                        <span
                          className={
                            'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ring-1 ' +
                            (STATUS_ACCENT[u.status] ??
                              'bg-muted-foreground/10 text-muted-foreground ring-muted-foreground/20')
                          }
                        >
                          {u.status}
                        </span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>

              <Card className="ring-1 ring-violet-500/10 bg-gradient-to-br from-violet-500/[0.04] to-transparent">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <span className="inline-block h-2 w-2 rounded-full bg-violet-400" />
                    Recent AI insights
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {d.recentInsights.length === 0 && (
                    <p className="text-muted-foreground">No insights yet.</p>
                  )}
                  {d.recentInsights.map((i) => (
                    <div
                      key={i.id}
                      className="rounded-md border border-violet-500/15 bg-violet-500/[0.03] p-3"
                    >
                      <p className="text-sm">{i.summary}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {new Date(i.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          );
        }}
      </DataView>
    </div>
  );
}
