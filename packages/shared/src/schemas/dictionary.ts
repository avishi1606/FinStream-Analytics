import { z } from 'zod';

export const createDictionaryEntrySchema = z.object({
  dataSourceId: z.string().min(1),
  columnName: z.string().min(1).max(200),
  dataType: z.string().max(50),
  description: z.string().max(5000).optional(),
  exampleValues: z.array(z.string()).optional(),
  isRequired: z.boolean().default(false),
  notes: z.string().max(10000).optional(),
  metabaseNotes: z.string().max(10000).optional(),
  gatewayNotes: z.string().max(10000).optional(),
  usedByMetricIds: z.array(z.string()).default([]),
});

export const updateDictionaryEntrySchema = createDictionaryEntrySchema.partial();

export type CreateDictionaryEntryInput = z.infer<typeof createDictionaryEntrySchema>;
export type UpdateDictionaryEntryInput = z.infer<typeof updateDictionaryEntrySchema>;
