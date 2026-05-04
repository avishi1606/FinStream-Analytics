'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { DataView } from '@/components/data-view';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type MetricListItem = {
  id: string;
  metricKey: string;
  outputUnit: string;
  isActive: boolean;
  methodology: { title: string; metricKey: string };
};

export default function MetricsListPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['metrics-definitions'],
    queryFn: async () => {
      const res = await apiClient.get<MetricListItem[]>('/metrics/definitions');
      return res.data;
    },
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Metrics</h1>
        <p className="text-sm text-muted-foreground">
          All metric definitions. Click into one for methodology, breakdowns, and trends.
        </p>
      </div>
      <DataView isLoading={isLoading} error={error} data={data} empty="No metrics defined yet.">
        {(items) => (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {items.map((m) => (
              <Link key={m.id} href={`/metrics/${m.metricKey}`}>
                <Card className="h-full hover:border-primary/50 transition-colors">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">
                        {m.methodology?.title ?? m.metricKey}
                      </CardTitle>
                      <Badge variant="outline">{m.outputUnit}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground">
                    {m.metricKey}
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
