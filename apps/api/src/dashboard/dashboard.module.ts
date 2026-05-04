import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { MetricsModule } from '../metrics/metrics.module';

@Module({
  imports: [MetricsModule],
  controllers: [DashboardController],
})
export class DashboardModule {}
