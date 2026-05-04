import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { LlmMessage } from './llm.provider';
import type { DataSnapshot } from './data-aggregator.service';

export type InsightContext = {
  methodology: unknown;
  dictionary: unknown;
  recentMetrics: unknown;
  snapshot?: DataSnapshot;
};

@Injectable()
export class PromptBuilderService {
  constructor(private readonly prisma: PrismaService) {}

  async buildContext(metricKeys?: string[], snapshot?: DataSnapshot): Promise<InsightContext> {
    const [methodologies, dictionary, recentMetrics] = await Promise.all([
      this.prisma.analysisMethodology.findMany({
        where: { deletedAt: null, ...(metricKeys?.length ? { metricKey: { in: metricKeys } } : {}) },
        include: { currentVersion: true },
        take: 20,
      }),
      this.prisma.dataDictionaryEntry.findMany({
        where: { deletedAt: null },
        include: { dataSource: { select: { name: true, kind: true } } },
        take: 200,
      }),
      this.prisma.metricResult.findMany({
        orderBy: { periodStart: 'desc' },
        take: 50,
        include: { metricDefinition: { select: { metricKey: true } } },
      }),
    ]);
    return { methodology: methodologies, dictionary, recentMetrics, snapshot };
  }

  buildMessages(userMessage: string, ctx: InsightContext): LlmMessage[] {
    return [
      {
        role: 'system',
        content:
          'You are a payment operations analyst assistant. Use ONLY the provided context (methodology, data dictionary, recent metrics, snapshot of aggregated data). When stating facts, cite specific numbers from the snapshot. If the snapshot does not contain the answer, say so explicitly. Always note whether you are reporting a count-weighted or macro-average rate when discussing success rates.',
      },
      {
        role: 'user',
        content: JSON.stringify({
          userMessage,
          context: ctx,
        }),
      },
    ];
  }
}
