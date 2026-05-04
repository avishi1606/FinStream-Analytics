'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { DataView } from '@/components/data-view';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

type DataSource = { id: string; name: string; kind: string };
const KINDS = ['METABASE', 'GATEWAY', 'SETTLEMENT', 'TRANSACTION', 'CUSTOM'];

export default function AdminSettingsPage() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [kind, setKind] = useState('METABASE');

  const list = useQuery({
    queryKey: ['data-sources'],
    queryFn: async () => (await apiClient.get<DataSource[]>('/data-sources')).data,
  });

  const create = useMutation({
    mutationFn: async () => {
      await apiClient.post('/data-sources', { name, kind });
    },
    onSuccess: () => {
      setName('');
      qc.invalidateQueries({ queryKey: ['data-sources'] });
    },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle>Add data source</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3 md:flex-row md:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <div className="space-y-1">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label>Kind</Label>
              <select
                className="h-10 rounded-md border bg-background px-3 text-sm"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Saving…' : 'Add'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <DataView
        isLoading={list.isLoading}
        error={list.error}
        data={list.data}
        empty="No data sources yet."
      >
        {(rows) => (
          <Card>
            <CardHeader>
              <CardTitle>Data sources</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {rows.map((s) => (
                <div key={s.id} className="flex items-center justify-between border-b py-2">
                  <span>{s.name}</span>
                  <Badge variant="outline">{s.kind}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </DataView>
    </div>
  );
}
