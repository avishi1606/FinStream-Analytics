'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarRange, Database, Loader2, Play, RotateCcw, FileText } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type ScopeMetric = {
  id: string;
  metricKey: string;
  title: string;
  outputUnit: string;
  dataSourceId: string | null;
  engine: string | null;
};

type ScopeSource = { id: string; name: string; metricCount: number };

type ScopeUpload = {
  id: string;
  originalName: string;
  dataSourceId: string;
  dataSourceName?: string;
  createdAt: string;
  rowCount: number | null;
  minEventDate: string | null;
  maxEventDate: string | null;
};

type ScopeResponse = {
  dataSources: ScopeSource[];
  metrics: ScopeMetric[];
  uploads: ScopeUpload[];
};

type RecomputeResult = {
  computed: number;
  failed: number;
  total: number;
  results: Array<{
    metricDefinitionId: string;
    metricKey: string;
    title: string;
    status: 'ok' | 'failed';
    value?: number;
    error?: string;
  }>;
};

const PRESETS = [
  { id: 'dataRange', label: 'Uploaded data' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last7', label: 'Last 7 days' },
  { id: 'last30', label: 'Last 30 days' },
  { id: 'mtd', label: 'Month to date' },
  { id: 'lastMonth', label: 'Last month' },
  { id: 'custom', label: 'Custom' },
] as const;

type PresetId = (typeof PRESETS)[number]['id'];

const ymd = (d: Date) => d.toISOString().slice(0, 10);

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function uploadDataRange(uploads: ScopeUpload[]): { from: string; to: string } | null {
  let min: Date | null = null;
  let max: Date | null = null;
  for (const u of uploads) {
    if (!u.minEventDate) continue;
    const a = new Date(u.minEventDate);
    const b = u.maxEventDate ? new Date(u.maxEventDate) : a;
    if (!min || a < min) min = a;
    if (!max || b > max) max = b;
  }
  if (!min || !max) return null;
  return { from: ymd(startOfDay(min)), to: ymd(startOfDay(max)) };
}

function rangeForPreset(
  preset: PresetId,
  uploads: ScopeUpload[] = [],
): { from: string; to: string } | null {
  const today = startOfDay(new Date());
  switch (preset) {
    case 'dataRange':
      return uploadDataRange(uploads);
    case 'today':
      return { from: ymd(today), to: ymd(today) };
    case 'yesterday': {
      const y = addDays(today, -1);
      return { from: ymd(y), to: ymd(y) };
    }
    case 'last7':
      return { from: ymd(addDays(today, -6)), to: ymd(today) };
    case 'last30':
      return { from: ymd(addDays(today, -29)), to: ymd(today) };
    case 'mtd': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { from: ymd(start), to: ymd(today) };
    }
    case 'lastMonth': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: ymd(start), to: ymd(end) };
    }
    case 'custom':
    default:
      return null;
  }
}

type Props = {
  onRunComplete?: (r: RecomputeResult) => void;
};

export function DataPeriodPicker({ onRunComplete }: Props) {
  const qc = useQueryClient();

  const scope = useQuery({
    queryKey: ['dashboard-scope'],
    queryFn: async () => {
      const res = await apiClient.get<ScopeResponse>('/dashboard/scope');
      return res.data;
    },
  });

  const [preset, setPreset] = useState<PresetId>('dataRange');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [uploadId, setUploadId] = useState<string>('');
  const [lastRun, setLastRun] = useState<RecomputeResult | null>(null);
  const didInit = useRef(false);

  const uploads = scope.data?.uploads ?? [];

  // When scope loads or preset changes, apply date range.
  useEffect(() => {
    const r = rangeForPreset(preset, uploads);
    if (r) {
      setFrom(r.from);
      setTo(r.to);
    }
  }, [preset, uploads]);

  // On first scope load, default to uploaded data range and select Metabase if present.
  useEffect(() => {
    if (!scope.data || didInit.current) return;
    didInit.current = true;
    const dr = uploadDataRange(scope.data.uploads);
    if (dr) {
      setFrom(dr.from);
      setTo(dr.to);
      setPreset('dataRange');
    }
    const metabase = scope.data.dataSources.find((s) => s.name.toLowerCase().includes('metabase'));
    if (metabase) {
      setSelectedSources([metabase.id]);
      const first = scope.data.uploads.find((u) => u.dataSourceId === metabase.id);
      if (first) setUploadId(first.id);
    }
  }, [scope.data]);

  // If sources selection narrows to a single source, allow upload-narrowing; reset upload otherwise.
  useEffect(() => {
    if (selectedSources.length !== 1) setUploadId('');
  }, [selectedSources]);

  const sources = scope.data?.dataSources ?? [];
  const dataRangeHint = uploadDataRange(uploads);
  const eligibleUploads = useMemo(() => {
    if (selectedSources.length !== 1) return [];
    return uploads.filter((u) => u.dataSourceId === selectedSources[0]);
  }, [uploads, selectedSources]);

  const targetMetricCount = useMemo(() => {
    if (!scope.data) return 0;
    if (selectedSources.length === 0) return scope.data.metrics.length;
    return scope.data.metrics.filter(
      (m) => m.dataSourceId && selectedSources.includes(m.dataSourceId),
    ).length;
  }, [scope.data, selectedSources]);

  const recompute = useMutation({
    mutationFn: async () => {
      const periodStart = new Date(`${from}T00:00:00.000Z`).toISOString();
      const periodEnd = new Date(`${to}T23:59:59.999Z`).toISOString();
      const res = await apiClient.post<RecomputeResult>('/dashboard/recompute', {
        periodStart,
        periodEnd,
        dataSourceIds: selectedSources.length ? selectedSources : undefined,
        uploadId: uploadId || undefined,
      });
      return res.data;
    },
    onSuccess: (data) => {
      setLastRun(data);
      // Refresh anything dashboard-related.
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      qc.invalidateQueries({ queryKey: ['payment-performance'] });
      qc.invalidateQueries({ queryKey: ['gateway-fee-pct'] });
      qc.invalidateQueries({ queryKey: ['metric-results'] });
      onRunComplete?.(data);
    },
  });

  const toggleSource = (id: string) => {
    setSelectedSources((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };
  const reset = () => {
    setPreset('dataRange');
    const dr = uploadDataRange(uploads);
    if (dr) {
      setFrom(dr.from);
      setTo(dr.to);
    }
    setSelectedSources([]);
    setUploadId('');
  };

  const fromValid = !!from;
  const toValid = !!to && to >= from;
  const canRun = fromValid && toValid && targetMetricCount > 0 && !recompute.isPending;

  const presetSummary = PRESETS.find((p) => p.id === preset)?.label ?? 'Custom';

  return (
    <div className="rounded-xl border border-indigo-500/20 bg-gradient-to-br from-indigo-500/[0.07] via-violet-500/[0.04] to-transparent p-4 shadow-sm ring-1 ring-indigo-500/10">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
        {/* Period */}
        <div className="min-w-[260px]">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <CalendarRange className="h-3.5 w-3.5 text-indigo-300" /> Period
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs ring-1 transition-colors',
                  preset === p.id
                    ? 'bg-indigo-500/20 text-indigo-100 ring-indigo-400/40'
                    : 'bg-background/40 text-muted-foreground ring-border hover:text-foreground hover:ring-indigo-500/30',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value);
                if (preset !== 'custom') setPreset('custom');
              }}
              className="h-8 w-[150px]"
            />
            <span className="text-muted-foreground">→</span>
            <Input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                if (preset !== 'custom') setPreset('custom');
              }}
              className="h-8 w-[150px]"
            />
          </div>
          {!toValid && (
            <p className="mt-1 text-[11px] text-rose-400">End date must be on or after start.</p>
          )}
          {dataRangeHint && (
            <p className="mt-1.5 text-[11px] text-cyan-200/90">
              Parsed uploads span{' '}
              <span className="font-medium text-foreground">{dataRangeHint.from}</span> →{' '}
              <span className="font-medium text-foreground">{dataRangeHint.to}</span>. Use{' '}
              <span className="font-medium">Uploaded data</span> then Run.
            </p>
          )}
          {uploads.length > 0 && !dataRangeHint && (
            <p className="mt-1.5 text-[11px] text-amber-200/90">
              No event dates on uploads — reprocess the file on the Uploads page after updating the
              API.
            </p>
          )}
        </div>

        {/* Data sources */}
        <div className="min-w-[260px] flex-1">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Database className="h-3.5 w-3.5 text-cyan-300" /> Data sources
            {selectedSources.length === 0 && (
              <span className="text-[10px] font-normal normal-case text-muted-foreground/80">
                (all)
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {sources.map((s) => {
              const active = selectedSources.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleSource(s.id)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-xs ring-1 transition-colors',
                    active
                      ? 'bg-cyan-500/20 text-cyan-100 ring-cyan-400/40'
                      : 'bg-background/40 text-muted-foreground ring-border hover:text-foreground hover:ring-cyan-500/30',
                  )}
                  title={`${s.metricCount} metric${s.metricCount === 1 ? '' : 's'} use this source`}
                >
                  {s.name}
                  <span className="ml-1.5 text-[10px] text-muted-foreground/80">
                    {s.metricCount}
                  </span>
                </button>
              );
            })}
            {sources.length === 0 && (
              <span className="text-xs text-muted-foreground">No data sources configured.</span>
            )}
          </div>
          {selectedSources.length === 1 && eligibleUploads.length > 0 && (
            <div className="mt-2">
              <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <FileText className="h-3.5 w-3.5 text-violet-300" /> Limit to upload (optional)
              </label>
              <select
                value={uploadId}
                onChange={(e) => setUploadId(e.target.value)}
                className="h-8 w-full max-w-md rounded-md border border-input bg-background/60 px-2 text-xs"
              >
                <option value="">All parsed uploads in this source</option>
                {eligibleUploads.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.originalName}
                    {u.rowCount != null ? ` · ${u.rowCount.toLocaleString()} rows` : ''}
                    {u.minEventDate
                      ? ` · ${u.minEventDate.slice(0, 10)} → ${u.maxEventDate?.slice(0, 10) ?? '?'}`
                      : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Action */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={reset}
              disabled={recompute.isPending}
              className="h-8"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              size="sm"
              onClick={() => recompute.mutate()}
              disabled={!canRun}
              className="h-8 bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white shadow hover:from-indigo-400 hover:to-fuchsia-400"
            >
              {recompute.isPending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="mr-1.5 h-3.5 w-3.5" />
              )}
              {recompute.isPending
                ? 'Running…'
                : `Run on ${targetMetricCount} metric${targetMetricCount === 1 ? '' : 's'}`}
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            <span className="text-foreground/80">{presetSummary}</span> · {from} → {to}
            {selectedSources.length > 0 && ' · '}
            {selectedSources.length > 0 && (
              <span className="text-foreground/80">
                {selectedSources
                  .map((id) => sources.find((s) => s.id === id)?.name ?? id)
                  .join(', ')}
              </span>
            )}
          </p>
        </div>
      </div>

      {recompute.isError && (
        <div className="mt-3 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          Recompute failed: {(recompute.error as Error)?.message ?? 'unknown error'}
        </div>
      )}
      {lastRun && !recompute.isPending && (
        <div className="mt-3 rounded-md border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2 text-xs text-emerald-100">
          <span className="font-semibold">Recompute complete.</span> {lastRun.computed} succeeded
          {lastRun.failed > 0 && (
            <span className="text-rose-300"> · {lastRun.failed} failed</span>
          )}{' '}
          across {lastRun.total} metric{lastRun.total === 1 ? '' : 's'}.
          {lastRun.failed > 0 && (
            <ul className="mt-1.5 list-inside list-disc text-rose-300/90">
              {lastRun.results
                .filter((r) => r.status === 'failed')
                .map((r) => (
                  <li key={r.metricDefinitionId}>
                    <span className="font-mono">{r.metricKey}</span>: {r.error}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
