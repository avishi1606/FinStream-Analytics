import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateAlertInput } from '@paymentsx/shared';

@Injectable()
export class AlertsService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.alert.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: { metricDefinition: { select: { metricKey: true } } },
    });
  }

  async get(id: string) {
    const row = await this.prisma.alert.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw new NotFoundException('Alert not found');
    return row;
  }

  create(input: CreateAlertInput) {
    return this.prisma.alert.create({
      data: {
        metricDefinitionId: input.metricDefinitionId,
        rule: input.rule,
        severity: input.severity,
        state: 'OPEN',
      },
    });
  }

  async updateState(id: string, state: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED') {
    await this.get(id);
    return this.prisma.alert.update({
      where: { id },
      data: { state },
    });
  }
}
