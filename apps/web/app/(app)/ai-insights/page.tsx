'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { apiClient } from '@/lib/api-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { DataView } from '@/components/data-view';
import { Badge } from '@/components/ui/badge';

type Insight = {
  id: string;
  prompt: string;
  summary: string;
  keyTrend?: string | null;
  anomalies: string[];
  reasons: string[];
  actions: string[];
  followUps: string[];
  confidence?: number | null;
  model?: string | null;
  createdAt: string;
};

const SUGGESTIONS = [
  'Which payment gateway received the most orders?',
  'Which payment method has the highest success rate?',
  'Top cancellation reasons',
  'Breakdown by product type',
  'Summary',
];

export default function AiInsightsPage() {
  const qc = useQueryClient();
  const [message, setMessage] = useState('');

  const list = useQuery({
    queryKey: ['ai-insights'],
    queryFn: async () => (await apiClient.get<Insight[]>('/ai-insights')).data,
  });

  const ask = useMutation({
    mutationFn: async (text: string) => {
      const res = await apiClient.post<Insight>('/ai-insights/chat', { message: text });
      return res.data;
    },
    onSuccess: () => {
      setMessage('');
      qc.invalidateQueries({ queryKey: ['ai-insights'] });
    },
  });

  const askError = ask.error as AxiosError<{ message?: string | string[] }> | null;
  const errorMessage = askError
    ? (() => {
        const m = askError.response?.data?.message;
        if (Array.isArray(m)) return m.join('; ');
        if (typeof m === 'string') return m;
        return askError.message;
      })()
    : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">AI Insights</h1>
        <p className="text-sm text-muted-foreground">
          Ask in plain English. The model uses your saved methodology and data dictionary as context.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ask</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (message.trim()) ask.mutate(message);
            }}
          >
            <Textarea
              rows={3}
              placeholder="Which payment gateway received the most orders?"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={ask.isPending || !message.trim()}>
                {ask.isPending ? 'Thinking…' : 'Ask'}
              </Button>
              {SUGGESTIONS.map((s) => (
                <Button
                  key={s}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={ask.isPending}
                  onClick={() => {
                    setMessage(s);
                    ask.mutate(s);
                  }}
                >
                  {s}
                </Button>
              ))}
            </div>
            {errorMessage && (
              <p className="text-sm text-destructive">
                AI request failed: {errorMessage}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Common questions are answered locally from your ingested data. For free-form
              narrative answers, set <code>GROQ_API_KEY</code> on the API and restart it.
            </p>
          </form>
        </CardContent>
      </Card>

      <DataView
        isLoading={list.isLoading}
        error={list.error}
        data={list.data}
        empty="No insights yet."
      >
        {(rows) => (
          <div className="space-y-3">
            {rows.map((i) => (
              <Card key={i.id}>
                <CardHeader>
                  <CardTitle className="text-base">{i.prompt}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>{i.summary}</p>
                  {i.keyTrend && (
                    <div>
                      <div className="font-medium text-muted-foreground">Key trend</div>
                      <p>{i.keyTrend}</p>
                    </div>
                  )}
                  {i.anomalies?.length > 0 && (
                    <div>
                      <div className="font-medium text-muted-foreground">Anomalies</div>
                      <ul className="list-disc pl-5">
                        {i.anomalies.map((a, idx) => (
                          <li key={idx}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {i.actions?.length > 0 && (
                    <div>
                      <div className="font-medium text-muted-foreground">Suggested actions</div>
                      <ul className="list-disc pl-5">
                        {i.actions.map((a, idx) => (
                          <li key={idx}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {i.followUps?.length > 0 && (
                    <div>
                      <div className="font-medium text-muted-foreground">Try next</div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {i.followUps.map((f, idx) => (
                          <Button
                            key={idx}
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={ask.isPending}
                            onClick={() => {
                              setMessage(f);
                              ask.mutate(f);
                            }}
                          >
                            {f}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {i.model && <Badge variant="outline">{i.model}</Badge>}
                    {i.confidence != null && (
                      <Badge variant="outline">
                        confidence {(i.confidence * 100).toFixed(0)}%
                      </Badge>
                    )}
                    <span>{new Date(i.createdAt).toLocaleString()}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </DataView>
    </div>
  );
}
