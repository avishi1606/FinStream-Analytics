export type LlmMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export interface LlmProvider {
  completeJson<T>(messages: LlmMessage[], schemaHint: string): Promise<{ raw: string; parsed: T; latencyMs: number }>;
}
