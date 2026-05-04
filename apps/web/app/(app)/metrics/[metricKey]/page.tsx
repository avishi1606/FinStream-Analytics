'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { apiClient } from '@/lib/api-client';
import { DataView } from '@/components/data-view';
import { KpiCard } from '@/components/kpi-card';
import { TrendChart } from '@/components/trend-chart';
import { MethodologyPanel } from '@/components/methodology-panel';
import { BreakdownTable, type BreakdownRow } from '@/components/breakdown-table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type AggregationJson = {
  engine?: string;
  groupBy?: string[];
} & Record<string, unknown>;

type MetricDef = {
  id: string;
  metricKey: string;
  outputUnit: string;
  aggregationJson?: AggregationJson | null;
  methodology: {
    title: string;
    description?: string | null;
    rationale?: string | null;
    currentVersion: { version: number; formula?: string | null; calculationLogic?: string | null } | null;
  };
};

type MetricResultDimensions = {
  numerator?: number;
  denominator?: number;
  totalRows?: number;
  multiplier?: number;
  groupBy?: string[];
  groupsConsidered?: number;
  groupsCounted?: number;
  groupsExcludedSmall?: number;
  rowsAfterFilter?: number;
  perGroup?: BreakdownRow[];
} & Record<string, unknown>;

type MetricResult = {
  id: string;
  value: number;
  periodStart: string;
  periodEnd: string;
  dimensionsJson?: MetricResultDimensions | null;
};

export default function MetricDetailPage() {
  const params = useParams<{ metricKey: string }>();
  const key = params.metricKey;

  const def = useQuery({
    queryKey: ['metric-def', key],
    queryFn: async () => (await apiClient.get<MetricDef>(`/metrics/by-key/${key}`)).data,
  });

  const results = useQuery({
    queryKey: ['metric-results', key],
    queryFn: async () =>
      (await apiClient.get<MetricResult[]>(`/metrics/by-key/${key}/results`)).data,
  });

  const latest = results.data?.[0];
  const dim = latest?.dimensionsJson;
  const perGroup = (dim?.perGroup ?? []) as BreakdownRow[];
  const hasBreakdown = perGroup.length > 0;
  const groupBy = (dim?.groupBy as string[] | undefined) ?? def.data?.aggregationJson?.groupBy;
  const engine = def.data?.aggregationJson?.engine as string | undefined;
  const baseCurrency = (dim?.baseCurrency as string | undefined) ?? undefined;
  const isValueRatio = engine === 'currency_normalised_ratio_v1';
  const breakdownLabels = isValueRatio
    ? {
        numLabel: 'Fee rows',
        denLabel: 'Capture rows',
        numAmountLabel: `Fees${baseCurrency ? ` (${baseCurrency})` : ''}`,
        denAmountLabel: `Captures${baseCurrency ? ` (${baseCurrency})` : ''}`,
        baseCurrency,
        filterPlaceholder: 'e.g. 2026-04-30',
      }
    : { numLabel: 'Successes', denLabel: 'Orders' };

  return (
    <div className="space-y-6">
      <DataView
        isLoading={def.isLoading}
        error={def.error}
        data={def.data}
        empty="Metric not found."
      >
        {(d) => (
          <>
            <div>
              <h1 className="text-2xl font-semibold">{d.methodology.title}</h1>
              <p className="text-sm text-muted-foreground">{d.metricKey}</p>
            </div>

            <Tabs defaultValue="overview">
              <TabsList>
                <TabsTrigger value="overview">Overview</TabsTrigger>
                {hasBreakdown && <TabsTrigger value="breakdown">Breakdown</TabsTrigger>}
                <TabsTrigger value="methodology">Methodology</TabsTrigger>
                <TabsTrigger value="history">History</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <KpiCard
                    title="Current"
                    value={latest ? latest.value.toFixed(2) : '—'}
                    hint={d.outputUnit}
                  />
                  <KpiCard title="Periods recorded" value={results.data?.length ?? 0} />
                  <KpiCard
                    title={hasBreakdown ? 'Groups counted' : 'Unit'}
                    value={
                      hasBreakdown
                        ? (dim?.groupsCounted ?? perGroup.length)
                        : d.outputUnit
                    }
                    hint={
                      hasBreakdown && groupBy?.length
                        ? `grouped by ${groupBy.join(', ')}`
                        : undefined
                    }
                  />
                </div>
                <Card>
                  <CardHeader>
                    <CardTitle>Trend</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <TrendChart
                      data={(results.data ?? [])
                        .slice()
                        .reverse()
                        .map((r) => ({
                          label: new Date(r.periodStart).toLocaleDateString(),
                          value: r.value,
                        }))}
                    />
                  </CardContent>
                </Card>
              </TabsContent>

              {hasBreakdown && (
                <TabsContent value="breakdown" className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle>
                        Breakdown
                        {groupBy?.length ? (
                          <span className="ml-2 text-sm font-normal text-muted-foreground">
                            by {groupBy.join(', ')}
                          </span>
                        ) : null}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <BreakdownTable
                        rows={perGroup}
                        groupBy={groupBy}
                        unit={d.outputUnit}
                        {...breakdownLabels}
                      />
                    </CardContent>
                  </Card>
                </TabsContent>
              )}

              <TabsContent value="methodology">
                <MethodologyPanel
                  title={d.methodology.title}
                  description={d.methodology.description}
                  rationale={d.methodology.rationale}
                  currentVersion={d.methodology.currentVersion}
                />
              </TabsContent>

              <TabsContent value="history">
                <Card>
                  <CardHeader>
                    <CardTitle>Recent results</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-1 text-sm">
                      {(results.data ?? []).map((r) => (
                        <div key={r.id} className="flex items-center justify-between border-b py-1">
                          <span>
                            {new Date(r.periodStart).toLocaleDateString()} -{' '}
                            {new Date(r.periodEnd).toLocaleDateString()}
                          </span>
                          <span className="tabular-nums">{r.value.toFixed(4)}</span>
                        </div>
                      ))}
                      {(results.data ?? []).length === 0 && (
                        <p className="text-muted-foreground">No results recorded yet.</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </>
        )}
      </DataView>
    </div>
  );
}
