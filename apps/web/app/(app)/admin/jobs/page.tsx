'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DataView } from '@/components/data-view';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import type { ColumnDef } from '@tanstack/react-table';

type JobRun = {
  id: string;
  name: string;
  queue: string;
  status: string;
  attempts: number;
  createdAt: string;
  finishedAt?: string | null;
  error?: string | null;
};

const columns: ColumnDef<JobRun, unknown>[] = [
  { header: 'Queue', accessorKey: 'queue' },
  { header: 'Name', accessorKey: 'name' },
  {
    header: 'Status',
    accessorKey: 'status',
    cell: (c) => <Badge variant="outline">{c.getValue() as string}</Badge>,
  },
  { header: 'Attempts', accessorKey: 'attempts' },
  {
    header: 'Created',
    accessorKey: 'createdAt',
    cell: (c) => new Date(c.getValue() as string).toLocaleString(),
  },
];

export default function AdminJobsPage() {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ['job-runs'],
    queryFn: async () => (await apiClient.get<JobRun[]>('/jobs/runs')).data,
  });

  const trigger = useMutation({
    mutationFn: async () => (await apiClient.post('/jobs/trigger/daily-metrics')).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['job-runs'] }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Job runs</h1>
          <p className="text-sm text-muted-foreground">
            BullMQ-backed background work for ingestion, calculation, AI, and reports.
          </p>
        </div>
        <Button onClick={() => trigger.mutate()} disabled={trigger.isPending}>
          {trigger.isPending ? 'Queuing…' : 'Run daily metrics now'}
        </Button>
      </div>
      <DataView
        isLoading={list.isLoading}
        error={list.error}
        data={list.data}
        empty="No jobs have run yet."
      >
        {(rows) => (
          <Card>
            <CardHeader>
              <CardTitle>Recent runs</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable columns={columns} data={rows} />
            </CardContent>
          </Card>
        )}
      </DataView>
    </div>
  );
}
