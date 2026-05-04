import { z } from 'zod';

export const createAlertSchema = z.object({
  metricDefinitionId: z.string().min(1),
  rule: z.string().min(1).max(5000),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
});

export type CreateAlertInput = z.infer<typeof createAlertSchema>;
