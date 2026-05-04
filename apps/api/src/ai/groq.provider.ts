import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';
import type { LlmMessage, LlmProvider } from './llm.provider';

@Injectable()
export class GroqProvider implements LlmProvider {
  constructor(private readonly config: ConfigService<Env, true>) {}

  async completeJson<T>(messages: LlmMessage[], schemaHint: string): Promise<{ raw: string; parsed: T; latencyMs: number }> {
    const apiKey = this.config.get('GROQ_API_KEY', { infer: true });
    if (!apiKey) {
      throw new ServiceUnavailableException('GROQ_API_KEY is not configured');
    }
    const model = this.config.get('GROQ_MODEL', { infer: true });
    const started = Date.now();
    const body = {
      model,
      messages: [
        ...messages,
        {
          role: 'system' as const,
          content: `Respond with valid JSON only matching: ${schemaHint}`,
        },
      ],
      temperature: 0.2,
    };
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new ServiceUnavailableException(`Groq error: ${res.status} ${text}`);
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw = data.choices?.[0]?.message?.content ?? '{}';
    let parsed: T;
    try {
      parsed = JSON.parse(raw) as T;
    } catch {
      throw new ServiceUnavailableException('Model did not return valid JSON');
    }
    return { raw, parsed, latencyMs: Date.now() - started };
  }
}
