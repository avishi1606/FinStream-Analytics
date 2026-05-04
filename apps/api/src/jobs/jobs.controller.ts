import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JobRunsService } from './job-runs.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUES } from './queues';

@ApiTags('jobs')
@Controller('jobs')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class JobsController {
  constructor(
    private readonly jobRuns: JobRunsService,
    @InjectQueue(QUEUES.DAILY_METRICS) private readonly daily: Queue,
  ) {}

  @Get('runs')
  @Permissions(PermissionCode.ADMIN_SETTINGS)
  list() {
    return this.jobRuns.list();
  }

  @Get('runs/:id')
  @Permissions(PermissionCode.ADMIN_SETTINGS)
  get(@Param('id') id: string) {
    return this.jobRuns.get(id);
  }

  @Post('trigger/daily-metrics')
  @Permissions(PermissionCode.ADMIN_SETTINGS)
  async triggerDaily() {
    const run = await this.jobRuns.create({
      name: 'daily-metrics-manual',
      queue: QUEUES.DAILY_METRICS,
      payloadJson: { triggered: 'manual' },
    });
    await this.daily.add('run', { jobRunId: run.id }, { removeOnComplete: true });
    return run;
  }
}
