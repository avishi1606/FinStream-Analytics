'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { DataView } from '@/components/data-view';
import { MethodologyPanel } from '@/components/methodology-panel';
import { VersionDiff } from '@/components/version-diff';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

type Version = {
  id: string;
  version: number;
  formula?: string | null;
  calculationLogic?: string | null;
  notes?: string | null;
  createdAt: string;
};

type Methodology = {
  id: string;
  metricKey: string;
  title: string;
  description?: string | null;
  rationale?: string | null;
  currentVersionId?: string | null;
  versions: Version[];
  currentVersion: Version | null;
};

type DiffResponse = {
  left: Version;
  right: Version;
  diff: Record<string, { left: unknown; right: unknown }>;
};

export default function MethodologyDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const qc = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['methodology', id],
    queryFn: async () =>
      (await apiClient.get<Methodology>(`/analysis-lab/methodologies/${id}`)).data,
  });

  const [formula, setFormula] = useState('');
  const [calc, setCalc] = useState('');
  const [notes, setNotes] = useState('');

  const addVersion = useMutation({
    mutationFn: async () => {
      await apiClient.post(`/analysis-lab/methodologies/${id}/versions`, {
        formula: formula || undefined,
        calculationLogic: calc || undefined,
        notes: notes || undefined,
      });
    },
    onSuccess: () => {
      setFormula('');
      setCalc('');
      setNotes('');
      qc.invalidateQueries({ queryKey: ['methodology', id] });
    },
  });

  const [v1, setV1] = useState<number | ''>('');
  const [v2, setV2] = useState<number | ''>('');
  const compare = useQuery({
    queryKey: ['compare', id, v1, v2],
    enabled: v1 !== '' && v2 !== '',
    queryFn: async () =>
      (
        await apiClient.get<DiffResponse>(
          `/analysis-lab/methodologies/${id}/compare?v1=${v1}&v2=${v2}`,
        )
      ).data,
  });

  return (
    <div className="space-y-6">
      <DataView isLoading={isLoading} error={error} data={data}>
        {(m) => (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-semibold">{m.title}</h1>
                <p className="text-sm text-muted-foreground font-mono">{m.metricKey}</p>
              </div>
              {m.currentVersion && <Badge variant="secondary">v{m.currentVersion.version}</Badge>}
            </div>

            <Tabs defaultValue="current">
              <TabsList>
                <TabsTrigger value="current">Current</TabsTrigger>
                <TabsTrigger value="new-version">New version</TabsTrigger>
                <TabsTrigger value="history">History</TabsTrigger>
                <TabsTrigger value="compare">Compare</TabsTrigger>
              </TabsList>

              <TabsContent value="current">
                <MethodologyPanel
                  title={m.title}
                  description={m.description}
                  rationale={m.rationale}
                  currentVersion={m.currentVersion}
                />
              </TabsContent>

              <TabsContent value="new-version">
                <Card>
                  <CardHeader>
                    <CardTitle>Add version</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form
                      className="space-y-4"
                      onSubmit={(e) => {
                        e.preventDefault();
                        addVersion.mutate();
                      }}
                    >
                      <div className="space-y-2">
                        <Label>Formula</Label>
                        <Input
                          value={formula}
                          onChange={(e) => setFormula(e.target.value)}
                          placeholder="authorized / initiated"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Calculation logic</Label>
                        <Textarea
                          rows={6}
                          value={calc}
                          onChange={(e) => setCalc(e.target.value)}
                          placeholder="Numerator: ... ; Denominator: ... ; Exclusions: ..."
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Notes</Label>
                        <Textarea
                          rows={3}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                        />
                      </div>
                      <Button type="submit" disabled={addVersion.isPending}>
                        {addVersion.isPending ? 'Saving…' : 'Save new version'}
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="history">
                <Card>
                  <CardHeader>
                    <CardTitle>All versions</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {m.versions.map((v) => (
                      <div key={v.id} className="flex items-center justify-between border-b py-2">
                        <div>
                          <div className="font-medium">v{v.version}</div>
                          <div className="text-xs text-muted-foreground">
                            {new Date(v.createdAt).toLocaleString()}
                          </div>
                        </div>
                        {v.id === m.currentVersionId ? (
                          <Badge>current</Badge>
                        ) : (
                          <Badge variant="outline">archived</Badge>
                        )}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="compare">
                <Card>
                  <CardHeader>
                    <CardTitle>Compare versions</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        placeholder="v1"
                        className="w-24"
                        value={v1}
                        onChange={(e) =>
                          setV1(e.target.value ? Number(e.target.value) : '')
                        }
                      />
                      <span>→</span>
                      <Input
                        type="number"
                        placeholder="v2"
                        className="w-24"
                        value={v2}
                        onChange={(e) =>
                          setV2(e.target.value ? Number(e.target.value) : '')
                        }
                      />
                    </div>
                    {compare.data && (
                      <VersionDiff
                        leftVersion={compare.data.left.version}
                        rightVersion={compare.data.right.version}
                        diff={compare.data.diff}
                      />
                    )}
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
