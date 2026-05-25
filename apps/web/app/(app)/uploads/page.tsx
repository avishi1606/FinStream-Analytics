'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DataView } from '@/components/data-view';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import type { ColumnDef } from '@tanstack/react-table';
import { PAYMENT_GATEWAYS } from '@/lib/gateways';

const FINANCIAL_SOURCE_ID = 'seed_financial_action';

type DataSource = { id: string; name: string; kind: string };
type Upload = {
  id: string;
  originalName: string;
  status: string;
  sizeBytes: number;
  createdAt: string;
  errorJson?: Record<string, unknown> | null;
  dataSource: { name: string };
};

const MAX_MB = 300;
const MAX_BYTES = MAX_MB * 1024 * 1024;

function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function statusVariant(status: string): 'outline' | 'secondary' | 'destructive' {
  if (status === 'FAILED') return 'destructive';
  if (status === 'PARSED' || status === 'COMPLETED') return 'secondary';
  return 'outline';
}

function extractApiError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string | string[] } | undefined;
    if (data?.message) {
      return Array.isArray(data.message) ? data.message.join(', ') : data.message;
    }
    if (err.code === 'ERR_NETWORK') return 'Network error — could not reach the API.';
    if (err.response?.status) return `HTTP ${err.response.status} ${err.response.statusText}`;
    return err.message;
  }
  return err instanceof Error ? err.message : 'Unknown error';
}

export default function UploadsPage() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [sourceId, setSourceId] = useState<string>('');
  const [paymentGateway, setPaymentGateway] = useState<string>('checkout');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const sources = useQuery({
    queryKey: ['data-sources'],
    queryFn: async () => (await apiClient.get<DataSource[]>('/data-sources')).data,
  });

  const uploads = useQuery({
    queryKey: ['uploads'],
    queryFn: async () => (await apiClient.get<Upload[]>('/uploads')).data,
    refetchInterval: (query) => {
      const data = query.state.data as Upload[] | undefined;
      const stillProcessing = data?.some((u) => u.status === 'PENDING' || u.status === 'PARSING');
      return stillProcessing ? 2000 : false;
    },
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('dataSourceId', sourceId);
      if (sourceId === FINANCIAL_SOURCE_ID) {
        fd.append('paymentGateway', paymentGateway);
      }
      // IMPORTANT: do NOT set Content-Type manually — axios + the browser will
      // auto-add the correct `multipart/form-data; boundary=...` header. Setting
      // it manually without a boundary breaks the upload silently.
      const res = await apiClient.post<Upload>('/uploads', fd);
      return res.data;
    },
    onSuccess: (data) => {
      setBanner({
        kind: 'success',
        text: `"${data.originalName}" uploaded (${fmtBytes(data.sizeBytes)}). Parsing in background…`,
      });
      setSelectedFile(null);
      if (fileRef.current) fileRef.current.value = '';
      qc.invalidateQueries({ queryKey: ['uploads'] });
    },
    onError: (err) => {
      setBanner({ kind: 'error', text: `Upload failed: ${extractApiError(err)}` });
    },
  });

  const reprocess = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiClient.post(`/uploads/${id}/reprocess`);
      return res.data;
    },
    onSuccess: () => {
      setBanner({ kind: 'success', text: 'Reprocess queued.' });
      qc.invalidateQueries({ queryKey: ['uploads'] });
    },
    onError: (err) => {
      setBanner({ kind: 'error', text: `Reprocess failed: ${extractApiError(err)}` });
    },
  });

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 6000);
    return () => clearTimeout(t);
  }, [banner]);

  const columns: ColumnDef<Upload, unknown>[] = useMemo(
    () => [
      { header: 'File', accessorKey: 'originalName' },
      { header: 'Source', accessorFn: (r) => r.dataSource.name },
      {
        header: 'Status',
        accessorKey: 'status',
        cell: (c) => {
          const s = c.getValue() as string;
          return <Badge variant={statusVariant(s)}>{s}</Badge>;
        },
      },
      {
        header: 'Rows',
        accessorFn: (r) => (r.errorJson as { rowCount?: number } | null)?.rowCount ?? null,
        cell: (c) => {
          const v = c.getValue() as number | null;
          return v == null ? '—' : v.toLocaleString();
        },
      },
      {
        header: 'Size',
        accessorKey: 'sizeBytes',
        cell: (c) => fmtBytes(c.getValue() as number),
      },
      {
        header: 'Uploaded',
        accessorKey: 'createdAt',
        cell: (c) => new Date(c.getValue() as string).toLocaleString(),
      },
      {
        header: 'Actions',
        id: 'actions',
        cell: (c) => {
          const row = c.row.original;
          const busy = reprocess.isPending && reprocess.variables === row.id;
          const inFlight = row.status === 'PENDING' || row.status === 'PARSING';
          return (
            <Button
              size="sm"
              variant="outline"
              disabled={busy || inFlight}
              onClick={() => reprocess.mutate(row.id)}
            >
              {busy ? 'Queuing…' : inFlight ? 'Processing…' : 'Reprocess'}
            </Button>
          );
        },
      },
    ],
    [reprocess],
  );

  const isFinancialSource = sourceId === FINANCIAL_SOURCE_ID;
  const fileTooLarge = selectedFile != null && selectedFile.size > MAX_BYTES;
  const submitDisabled = upload.isPending || !selectedFile || !sourceId || fileTooLarge;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Uploads</h1>
        <p className="text-sm text-muted-foreground">
          CSV / XLSX from Metabase, gateway exports, settlement, and financial action reports.
        </p>
      </div>

      {banner && (
        <div
          className={
            'rounded-md border px-3 py-2 text-sm ' +
            (banner.kind === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-destructive/50 bg-destructive/10 text-destructive')
          }
        >
          {banner.text}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Upload file</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3 md:flex-row md:items-center"
            onSubmit={(e) => {
              e.preventDefault();
              setBanner(null);
              if (selectedFile && sourceId && !fileTooLarge) upload.mutate(selectedFile);
            }}
          >
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              required
            >
              <option value="">Select source…</option>
              {sources.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.kind})
                </option>
              ))}
            </select>
            {isFinancialSource && (
              <select
                className="h-10 rounded-md border bg-background px-3 text-sm"
                value={paymentGateway}
                onChange={(e) => setPaymentGateway(e.target.value)}
                aria-label="Payment gateway"
              >
                {PAYMENT_GATEWAYS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            )}
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="text-sm"
              required
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            />
            {selectedFile && (
              <span
                className={
                  'text-xs ' + (fileTooLarge ? 'text-destructive' : 'text-muted-foreground')
                }
              >
                {fmtBytes(selectedFile.size)}
                {fileTooLarge && ` — over ${MAX_MB} MB limit`}
              </span>
            )}
            <Button type="submit" disabled={submitDisabled}>
              {upload.isPending ? 'Uploading…' : 'Upload'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <DataView
        isLoading={uploads.isLoading}
        error={uploads.error}
        data={uploads.data}
        empty="No uploads yet."
      >
        {(rows) => <DataTable columns={columns} data={rows} />}
      </DataView>
    </div>
  );
}
