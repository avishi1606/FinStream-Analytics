'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { DataView } from '@/components/data-view';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import type { ColumnDef } from '@tanstack/react-table';

type Entry = {
  id: string;
  columnName: string;
  dataType: string;
  description?: string | null;
  isRequired: boolean;
  notes?: string | null;
  metabaseNotes?: string | null;
  gatewayNotes?: string | null;
  dataSource: { id: string; name: string; kind: string };
};

const columns: ColumnDef<Entry, unknown>[] = [
  {
    header: 'Source',
    accessorFn: (row) => row.dataSource.name,
    cell: (cell) => (
      <div className="flex items-center gap-2">
        <span className="font-medium">{cell.row.original.dataSource.name}</span>
        <Badge variant="outline">{cell.row.original.dataSource.kind}</Badge>
      </div>
    ),
  },
  { header: 'Column', accessorKey: 'columnName', cell: (c) => <span className="font-mono text-xs">{c.getValue() as string}</span> },
  { header: 'Type', accessorKey: 'dataType' },
  {
    header: 'Required',
    accessorKey: 'isRequired',
    cell: (c) => (c.getValue() ? <Badge>required</Badge> : <Badge variant="outline">optional</Badge>),
  },
  {
    header: 'Description',
    accessorKey: 'description',
    cell: (c) => <span className="text-xs text-muted-foreground">{(c.getValue() as string) ?? ''}</span>,
  },
];

export default function DataDictionaryPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dictionary'],
    queryFn: async () => (await apiClient.get<Entry[]>('/data-dictionary')).data,
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Data Dictionary</h1>
        <p className="text-sm text-muted-foreground">
          Every column from every source, with notes, types, and metric usage.
        </p>
      </div>
      <DataView
        isLoading={isLoading}
        error={error}
        data={data}
        empty="No dictionary entries yet."
      >
        {(rows) => <DataTable columns={columns} data={rows} />}
      </DataView>
    </div>
  );
}
