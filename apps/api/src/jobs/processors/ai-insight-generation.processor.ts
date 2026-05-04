import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { QUEUES } from '../queues';
import { JobRunsService } from '../job-runs.service';

@Processor(QUEUES.AI_INSIGHT_GENERATION)
export class AiInsightGenerationProcessor extends WorkerHost {
  constructor(private readonly jobRuns: JobRunsService) {
    super();
  }

  async process(job: Job<{ jobRunId?: string }>) {
    const runId = job.data.jobRunId;
    if (runId) await this.jobRuns.markRunning(runId);
    if (runId) await this.jobRuns.markCompleted(runId, { stub: true });
  }
}
