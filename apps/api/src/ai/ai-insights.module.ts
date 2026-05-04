import { Module } from '@nestjs/common';
import { AiInsightsService } from './ai-insights.service';
import { AiInsightsController } from './ai-insights.controller';
import { GroqProvider } from './groq.provider';
import { PromptBuilderService } from './prompt-builder.service';
import { DataAggregatorService } from './data-aggregator.service';
import { DeterministicEngineService } from './deterministic-engine.service';

@Module({
  controllers: [AiInsightsController],
  providers: [
    AiInsightsService,
    GroqProvider,
    PromptBuilderService,
    DataAggregatorService,
    DeterministicEngineService,
  ],
  exports: [AiInsightsService, PromptBuilderService, GroqProvider, DataAggregatorService],
})
export class AiInsightsModule {}
