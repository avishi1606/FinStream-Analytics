import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class JobRunsService {
  constructor(private readonly prisma: PrismaService) {}

  create(input: { name: string; queue: string; payloadJson?: Prisma.InputJsonValue }) {
    return this.prisma.jobRun.create({
      data: {
        name: input.name,
        queue: input.queue,
        status: 'PENDING',
        payloadJson: input.payloadJson,
      },
    });
  }

  async markRunning(id: string) {
    return this.prisma.jobRun.update({
      where: { id },
      data: { status: 'RUNNING', startedAt: new Date(), attempts: { increment: 1 } },
    });
  }

  async markCompleted(id: string, resultJson?: Prisma.InputJsonValue) {
    return this.prisma.jobRun.update({
      where: { id },
      data: { status: 'COMPLETED', finishedAt: new Date(), resultJson },
    });
  }

  async markFailed(id: string, error: string) {
    return this.prisma.jobRun.update({
      where: { id },
      data: { status: 'FAILED', finishedAt: new Date(), error },
    });
  }

  list(limit = 100) {
    return this.prisma.jobRun.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async get(id: string) {
    return this.prisma.jobRun.findUnique({ where: { id } });
  }
}
