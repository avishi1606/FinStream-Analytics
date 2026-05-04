import { z } from 'zod';

export const createMethodologySchema = z.object({
  metricKey: z.string().min(1).max(100).regex(/^[a-z0-9_]+$/),
  title: z.string().min(1).max(300),
  description: z.string().max(10000).optional(),
  rationale: z.string().max(10000).optional(),
  isActive: z.boolean().default(true),
});

export const updateMethodologySchema = createMethodologySchema.partial();

export const createAnalysisVersionSchema = z.object({
  calculationLogic: z.string().max(50000).optional(),
  formula: z.string().max(10000).optional(),
  inputColumnsJson: z.record(z.string(), z.unknown()).optional(),
  exclusionsJson: z.record(z.string(), z.unknown()).optional(),
  thresholdsJson: z.record(z.string(), z.unknown()).optional(),
  examplesJson: z.array(z.record(z.string(), z.unknown())).optional(),
  notes: z.string().max(10000).optional(),
});

export type CreateMethodologyInput = z.infer<typeof createMethodologySchema>;
export type UpdateMethodologyInput = z.infer<typeof updateMethodologySchema>;
export type CreateAnalysisVersionInput = z.infer<typeof createAnalysisVersionSchema>;
