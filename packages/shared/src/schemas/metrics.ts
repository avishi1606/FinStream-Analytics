import { z } from 'zod';

/** Runtime metric spec — interpreted by MetricCalculationEngine (no hardcoded formulas in code). */
export const metricDefinitionBodySchema = z.object({
  methodologyId: z.string().min(1),
  metricKey: z.string().min(1).max(100),
  aggregationJson: z.record(z.string(), z.unknown()),
  filtersJson: z.record(z.string(), z.unknown()).optional(),
  groupByJson: z.array(z.string()).optional(),
  outputUnit: z.enum(['PERCENT', 'COUNT', 'CURRENCY', 'RATIO', 'CUSTOM']),
  isActive: z.boolean().default(true),
});

export const updateMetricDefinitionSchema = metricDefinitionBodySchema.partial();

export const computeMetricQuerySchema = z.object({
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
  uploadId: z.string().min(1).optional(),
});

export const dashboardSummaryQuerySchema = z.object({
  periodStart: z.string().datetime().optional(),
  periodEnd: z.string().datetime().optional(),
});

export type MetricDefinitionBody = z.infer<typeof metricDefinitionBodySchema>;
export type UpdateMetricDefinitionInput = z.infer<typeof updateMetricDefinitionSchema>;
export type ComputeMetricQuery = z.infer<typeof computeMetricQuerySchema>;
export type DashboardSummaryQuery = z.infer<typeof dashboardSummaryQuerySchema>;
