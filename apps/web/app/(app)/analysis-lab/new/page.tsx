'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

export default function NewMethodologyPage() {
  const router = useRouter();
  const [metricKey, setMetricKey] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [rationale, setRationale] = useState('');
  const [error, setError] = useState<string | null>(null);

  const createMut = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{ id: string }>('/analysis-lab/methodologies', {
        metricKey,
        title,
        description: description || undefined,
        rationale: rationale || undefined,
      });
      return res.data;
    },
    onSuccess: (m) => router.push(`/analysis-lab/${m.id}`),
    onError: () => setError('Failed to create methodology'),
  });

  return (
    <div className="space-y-4 max-w-2xl">
      <h1 className="text-2xl font-semibold">New methodology</h1>
      <Card>
        <CardHeader>
          <CardTitle>Definition</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMut.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="metricKey">Metric key</Label>
              <Input
                id="metricKey"
                value={metricKey}
                onChange={(e) => setMetricKey(e.target.value)}
                placeholder="payment_acceptance_rate"
                pattern="[a-z0-9_]+"
                required
              />
              <p className="text-xs text-muted-foreground">
                Lowercase, digits, and underscores only.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Payment acceptance rate"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">What it measures</Label>
              <Textarea
                id="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rationale">Why it matters</Label>
              <Textarea
                id="rationale"
                rows={3}
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={createMut.isPending}>
              {createMut.isPending ? 'Creating…' : 'Create'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
