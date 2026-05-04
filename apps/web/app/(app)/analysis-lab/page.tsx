'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { DataView } from '@/components/data-view';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type Methodology = {
  id: string;
  metricKey: string;
  title: string;
  description?: string | null;
  isActive: boolean;
  currentVersion: { version: number } | null;
};

export default function AnalysisLabPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['methodologies'],
    queryFn: async () =>
      (await apiClient.get<Methodology[]>('/analysis-lab/methodologies')).data,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Analysis Lab</h1>
          <p className="text-sm text-muted-foreground">
            Document and version every metric: what it measures, why, and how.
          </p>
        </div>
        <Button asChild>
          <Link href="/analysis-lab/new">New methodology</Link>
        </Button>
      </div>
      <DataView
        isLoading={isLoading}
        error={error}
        data={data}
        empty="No methodologies yet. Create the first one."
      >
        {(items) => (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {items.map((m) => (
              <Link key={m.id} href={`/analysis-lab/${m.id}`}>
                <Card className="h-full hover:border-primary/50 transition-colors">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">{m.title}</CardTitle>
                      {m.currentVersion && (
                        <Badge variant="secondary">v{m.currentVersion.version}</Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-1 text-xs text-muted-foreground">
                    <div className="font-mono">{m.metricKey}</div>
                    {m.description && <p className="line-clamp-2">{m.description}</p>}
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </DataView>
    </div>
  );
}
