import { z } from 'zod';

export const createDataSourceSchema = z.object({
  name: z.string().min(1).max(200),
  kind: z.enum(['METABASE', 'GATEWAY', 'SETTLEMENT', 'TRANSACTION', 'CUSTOM']),
  configJson: z.record(z.string(), z.unknown()).optional(),
});

export const updateDataSourceSchema = createDataSourceSchema.partial();

export const uploadInitSchema = z.object({
  dataSourceId: z.string().min(1),
});

export type CreateDataSourceInput = z.infer<typeof createDataSourceSchema>;
export type UpdateDataSourceInput = z.infer<typeof updateDataSourceSchema>;
export type UploadInitInput = z.infer<typeof uploadInitSchema>;
