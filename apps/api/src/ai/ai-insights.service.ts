import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import {
  aiStructuredInsightSchema,
  type AiChatRequest,
  type AiStructuredInsight,
} from '@paymentsx/shared';
import type { Env } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import { GroqProvider } from './groq.provider';
import { PromptBuilderService } from './prompt-builder.service';
import { DataAggregatorService, type DataSnapshot } from './data-aggregator.service';
import { DeterministicEngineService } from './deterministic-engine.service';

@Injectable()
export class AiInsightsService {
  private readonly log = new Logger(AiInsightsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly groq: GroqProvider,
    private readonly prompts: PromptBuilderService,
    private readonly aggregator: DataAggregatorService,
    private readonly deterministic: DeterministicEngineService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async chat(input: AiChatRequest, userId?: string) {
    const periodStart = input.periodStart ? new Date(input.periodStart) : undefined;
    const periodEnd = input.periodEnd ? new Date(input.periodEnd) : undefined;

    const snapshot = await this.aggregator.snapshot({ periodStart, periodEnd });

    const detResult = this.deterministic.answer(input.message, snapshot);
    if (detResult.matched) {
      return this.persist({
        prompt: input.message,
        snapshot,
        validated: this.cleanInsight(detResult),
        model: 'deterministic_v1',
        latencyMs: 0,
        userId,
      });
    }

    const hasGroq = !!this.config.get('GROQ_API_KEY', { infer: true });
    if (hasGroq) {
      try {
        const ctx = await this.prompts.buildContext(input.metricKeys, snapshot);
        const messages = this.prompts.buildMessages(input.message, ctx);
        const schemaHint = JSON.stringify(aiStructuredInsightSchema.shape);
        const { parsed, latencyMs } = await this.groq.completeJson<AiStructuredInsight>(
          messages,
          schemaHint,
        );
        const validated = aiStructuredInsightSchema.parse(parsed);
        return this.persist({
          prompt: input.message,
          snapshot,
          validated,
          model: 'groq',
          latencyMs,
          userId,
        });
      } catch (e) {
        const reason = e instanceof Error ? e.message : String(e);
        this.log.warn(`Groq call failed, falling back to deterministic help: ${reason}`);
        const help = this.deterministic.fallbackHelp(snapshot, `LLM error: ${reason}`);
        return this.persist({
          prompt: input.message,
          snapshot,
          validated: help,
          model: 'deterministic_fallback',
          latencyMs: 0,
          userId,
        });
      }
    }

    const help = this.deterministic.fallbackHelp(snapshot, 'GROQ_API_KEY not configured');
    return this.persist({
      prompt: input.message,
      snapshot,
      validated: help,
      model: 'deterministic_help',
      latencyMs: 0,
      userId,
    });
  }

  list() {
    return this.prisma.aIInsight.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async get(id: string) {
    return this.prisma.aIInsight.findUnique({ where: { id } });
  }

  private cleanInsight(input: AiStructuredInsight & { matched?: boolean }): AiStructuredInsight {
    const { summary, keyTrend, anomalies, reasons, actions, confidence, followUps } = input;
    return { summary, keyTrend, anomalies, reasons, actions, confidence, followUps };
  }

  private persist(args: {
    prompt: string;
    snapshot: DataSnapshot;
    validated: AiStructuredInsight;
    model: string;
    latencyMs: number;
    userId?: string;
  }) {
    const { prompt, snapshot, validated, model, latencyMs, userId } = args;
    return this.prisma.aIInsight.create({
      data: {
        prompt,
        contextJson: { snapshot } as unknown as Prisma.InputJsonValue,
        summary: validated.summary,
        keyTrend: validated.keyTrend,
        anomalies: validated.anomalies ?? [],
        reasons: validated.reasons ?? [],
        actions: validated.actions ?? [],
        confidence: validated.confidence,
        followUps: validated.followUps ?? [],
        model,
        latencyMs,
        userId,
      },
    });
  }
}
