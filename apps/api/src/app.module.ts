import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { join } from 'path';
import { BullModule } from '@nestjs/bullmq';
import { validateEnv, type Env } from './config/env.schema';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { HealthModule } from './health/health.module';
import { DataSourcesModule } from './data-sources/data-sources.module';
import { DataDictionaryModule } from './data-dictionary/data-dictionary.module';
import { AnalysisLabModule } from './analysis-lab/analysis-lab.module';
import { MetricsModule } from './metrics/metrics.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { UploadsModule } from './uploads/uploads.module';
import { JobsModule } from './jobs/jobs.module';
import { AiInsightsModule } from './ai/ai-insights.module';
import { AlertsModule } from './alerts/alerts.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuditModule } from './audit/audit.module';
import { QUEUES } from './jobs/queues';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: [
        join(__dirname, '../../../.env'),
        join(process.cwd(), '.env'),
        join(process.cwd(), '../../.env'),
      ],
    }),
    PrismaModule,
    AuditModule,
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        connection: { url: config.get('REDIS_URL') },
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUES.UPLOAD_PROCESSING },
      { name: QUEUES.DAILY_METRICS },
      { name: QUEUES.DATA_QUALITY },
      { name: QUEUES.ANOMALY_DETECTION },
      { name: QUEUES.AI_INSIGHT_GENERATION },
      { name: QUEUES.SCHEDULED_REPORTS },
    ),
    AuthModule,
    HealthModule,
    DataSourcesModule,
    DataDictionaryModule,
    AnalysisLabModule,
    MetricsModule,
    DashboardModule,
    UploadsModule,
    JobsModule,
    AiInsightsModule,
    AlertsModule,
    NotificationsModule,
  ],
})
export class AppModule {}
