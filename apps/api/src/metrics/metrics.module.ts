import { Module } from '@nestjs/common';
import { MetricsService } from './metrics.service';
import { MetricsController } from './metrics.controller';
import { MetricCalculationEngineImpl } from './metric-calculation.engine';

@Module({
  controllers: [MetricsController],
  providers: [MetricsService, MetricCalculationEngineImpl],
  exports: [MetricsService, MetricCalculationEngineImpl],
})
export class MetricsModule {}
