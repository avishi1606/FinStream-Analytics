import { z } from 'zod';

export const aiChatRequestSchema = z.object({
  message: z.string().min(1).max(16000),
  metricKeys: z.array(z.string()).optional(),
  periodStart: z.string().datetime().optional(),
  periodEnd: z.string().datetime().optional(),
});

export const aiStructuredInsightSchema = z.object({
  summary: z.string(),
  keyTrend: z.string().optional(),
  anomalies: z.array(z.string()).optional(),
  reasons: z.array(z.string()).optional(),
  actions: z.array(z.string()).optional(),
  confidence: z.number().min(0).max(1).optional(),
  followUps: z.array(z.string()).optional(),
});

export type AiChatRequest = z.infer<typeof aiChatRequestSchema>;
export type AiStructuredInsight = z.infer<typeof aiStructuredInsightSchema>;
