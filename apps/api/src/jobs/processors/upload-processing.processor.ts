import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { QUEUES } from '../queues';
import { UploadsService } from '../../uploads/uploads.service';
import { JobRunsService } from '../job-runs.service';

@Processor(QUEUES.UPLOAD_PROCESSING, {
  // Big XLSX/CSV files can take well over BullMQ's default 30s lock window
  // while inserting JSONB rows in batches; extend so the worker isn't
  // told to abort and retry mid-flight (which produces "Missing lock for job"
  // errors and leaves uploads stuck in PARSING).
  lockDuration: 10 * 60 * 1000, // 10 minutes
  stalledInterval: 60 * 1000,
  maxStalledCount: 1,
  concurrency: 1,
})
export class UploadProcessingProcessor extends WorkerHost {
  private readonly log = new Logger(UploadProcessingProcessor.name);

  constructor(
    private readonly uploads: UploadsService,
    private readonly jobRuns: JobRunsService,
  ) {
    super();
  }

  async process(job: Job<{ uploadId: string; jobRunId?: string }>) {
    const runId = job.data.jobRunId;
    if (runId) await this.jobRuns.markRunning(runId);
    try {
      await this.uploads.processUpload(job.data.uploadId);
      if (runId) await this.jobRuns.markCompleted(runId, { uploadId: job.data.uploadId });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.log.error(msg);
      if (runId) await this.jobRuns.markFailed(runId, msg);
      throw e;
    }
  }
}
