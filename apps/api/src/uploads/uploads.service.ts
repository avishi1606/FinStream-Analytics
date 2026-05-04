import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { randomUUID } from 'crypto';
import type { Env } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import { ParserRegistry } from './parsers/parser.registry';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Prisma } from '@prisma/client';

/** Header normalization: trim, lowercase, collapse whitespace to underscores. */
function normalizeKey(k: string): string {
  return k.trim().toLowerCase().replace(/\s+/g, '_');
}

function normalizeRow(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    out[normalizeKey(k)] = typeof v === 'string' ? v.trim() : v;
  }
  return out;
}

function parseDateLoose(v: unknown): Date | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) return v;
  if (typeof v === 'number') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof v === 'string') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

@Injectable()
export class UploadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parsers: ParserRegistry,
    private readonly config: ConfigService<Env, true>,
    @InjectQueue('upload-processing') private readonly uploadQueue: Queue,
  ) {}

  async saveUpload(
    file: Express.Multer.File,
    dataSourceId: string,
    userId: string,
  ) {
    const source = await this.prisma.dataSource.findFirst({
      where: { id: dataSourceId, deletedAt: null },
    });
    if (!source) throw new NotFoundException('Data source not found');

    const baseDir = this.config.get('STORAGE_DIR', { infer: true });
    await mkdir(baseDir, { recursive: true });
    const id = randomUUID();
    const ext = file.originalname.includes('.') ? file.originalname.split('.').pop() : 'bin';
    const filename = `${id}.${ext}`;
    const storagePath = join(baseDir, filename);
    await writeFile(storagePath, file.buffer);

    const upload = await this.prisma.fileUpload.create({
      data: {
        id,
        dataSourceId,
        originalName: file.originalname,
        storagePath,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        status: 'PENDING',
        uploadedById: userId,
      },
    });

    await this.uploadQueue.add(
      'process',
      { uploadId: upload.id },
      { removeOnComplete: true, attempts: 3 },
    );

    return upload;
  }

  async getStatus(id: string) {
    const u = await this.prisma.fileUpload.findFirst({
      where: { id, deletedAt: null },
      include: { dataSource: { select: { name: true, kind: true } } },
    });
    if (!u) throw new NotFoundException('Upload not found');
    return u;
  }

  list() {
    return this.prisma.fileUpload.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { dataSource: { select: { name: true } } },
    });
  }

  /** Re-enqueue an existing upload for processing (useful after engine/parser updates). */
  async reprocess(id: string) {
    const upload = await this.prisma.fileUpload.findFirst({
      where: { id, deletedAt: null },
    });
    if (!upload) throw new NotFoundException('Upload not found');
    await this.prisma.fileUpload.update({
      where: { id },
      data: { status: 'PENDING' },
    });
    await this.uploadQueue.add(
      'process',
      { uploadId: id },
      { removeOnComplete: true, attempts: 3 },
    );
    return { ok: true, uploadId: id };
  }

  /** Called by the BullMQ worker. Parses the file and persists rows into IngestedRow. */
  async processUpload(uploadId: string) {
    const upload = await this.prisma.fileUpload.findUnique({
      where: { id: uploadId },
      include: { dataSource: true },
    });
    if (!upload) return;

    await this.prisma.fileUpload.update({
      where: { id: uploadId },
      data: { status: 'PARSING' },
    });

    const parser = this.parsers.resolve(upload.mimeType, upload.originalName);
    if (!parser) {
      await this.prisma.fileUpload.update({
        where: { id: uploadId },
        data: {
          status: 'FAILED',
          errorJson: { message: 'Unsupported file type' } as Prisma.InputJsonValue,
        },
      });
      return;
    }

    try {
      const fs = await import('fs/promises');
      const buf = await fs.readFile(upload.storagePath);
      const result = await parser.parse(buf, upload.originalName);

      if (result.errors.length) {
        await this.prisma.fileUpload.update({
          where: { id: uploadId },
          data: {
            status: 'FAILED',
            errorJson: { errors: result.errors } as Prisma.InputJsonValue,
          },
        });
        return;
      }

      const cfg =
        (upload.dataSource.configJson as { dateColumn?: string } | null) ?? {};
      const dateColumn = normalizeKey(cfg.dateColumn ?? 'created');

      // Wipe any prior IngestedRow rows for this upload so reprocessing is idempotent.
      await this.prisma.ingestedRow.deleteMany({ where: { fileUploadId: uploadId } });

      const records = result.rows.map((raw, i) => {
        const data = normalizeRow(raw);
        const eventDate = parseDateLoose(data[dateColumn]);
        return {
          fileUploadId: uploadId,
          dataSourceId: upload.dataSourceId,
          rowIndex: i,
          dataJson: data as Prisma.InputJsonValue,
          eventDate,
        };
      });

      const BATCH = 500;
      for (let i = 0; i < records.length; i += BATCH) {
        await this.prisma.ingestedRow.createMany({
          data: records.slice(i, i + BATCH),
          skipDuplicates: true,
        });
      }

      let minTs = Number.POSITIVE_INFINITY;
      let maxTs = Number.NEGATIVE_INFINITY;
      let datedRows = 0;
      for (const r of records) {
        if (r.eventDate instanceof Date) {
          const t = r.eventDate.getTime();
          if (t < minTs) minTs = t;
          if (t > maxTs) maxTs = t;
          datedRows += 1;
        }
      }
      const minDate = datedRows ? new Date(minTs) : null;
      const maxDate = datedRows ? new Date(maxTs) : null;

      await this.prisma.fileUpload.update({
        where: { id: uploadId },
        data: {
          status: 'PARSED',
          errorJson: {
            rowCount: records.length,
            dateColumn,
            minEventDate: minDate?.toISOString() ?? null,
            maxEventDate: maxDate?.toISOString() ?? null,
            datedRows,
          } as Prisma.InputJsonValue,
        },
      });
    } catch (e) {
      await this.prisma.fileUpload.update({
        where: { id: uploadId },
        data: {
          status: 'FAILED',
          errorJson: {
            message: e instanceof Error ? e.message : String(e),
          } as Prisma.InputJsonValue,
        },
      });
      throw e;
    }
  }

  previewParser(mimeType: string, filename: string, buffer: Buffer) {
    const parser = this.parsers.resolve(mimeType, filename);
    if (!parser) throw new BadRequestException('Unsupported file type');
    return parser.parse(buffer, filename);
  }
}
