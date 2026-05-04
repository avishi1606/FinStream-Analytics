import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { JobRunsService } from './job-runs.service';
import { JobsController } from './jobs.controller';
import { UploadProcessingProcessor } from './processors/upload-processing.processor';
import { DailyMetricsProcessor } from './processors/daily-metrics.processor';
import { DataQualityProcessor } from './processors/data-quality.processor';
import { AnomalyDetectionProcessor } from './processors/anomaly-detection.processor';
import { AiInsightGenerationProcessor } from './processors/ai-insight-generation.processor';
import { ScheduledReportsProcessor } from './processors/scheduled-reports.processor';
import { UploadsModule } from '../uploads/uploads.module';
import { QUEUES } from './queues';

@Module({
  imports: [
    UploadsModule,
    BullModule.registerQueue(
      { name: QUEUES.UPLOAD_PROCESSING },
      { name: QUEUES.DAILY_METRICS },
      { name: QUEUES.DATA_QUALITY },
      { name: QUEUES.ANOMALY_DETECTION },
      { name: QUEUES.AI_INSIGHT_GENERATION },
      { name: QUEUES.SCHEDULED_REPORTS },
    ),
  ],
  controllers: [JobsController],
  providers: [
    JobRunsService,
    UploadProcessingProcessor,
    DailyMetricsProcessor,
    DataQualityProcessor,
    AnomalyDetectionProcessor,
    AiInsightGenerationProcessor,
    ScheduledReportsProcessor,
  ],
  exports: [JobRunsService],
})
export class JobsModule {}
