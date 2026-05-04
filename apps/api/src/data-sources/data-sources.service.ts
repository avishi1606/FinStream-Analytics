import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateDataSourceInput, UpdateDataSourceInput } from '@paymentsx/shared';
import { Prisma } from '@prisma/client';

@Injectable()
export class DataSourcesService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.dataSource.findMany({
      where: { deletedAt: null },
      orderBy: { name: 'asc' },
    });
  }

  async get(id: string) {
    const row = await this.prisma.dataSource.findFirst({
      where: { id, deletedAt: null },
    });
    if (!row) throw new NotFoundException('Data source not found');
    return row;
  }

  create(input: CreateDataSourceInput) {
    return this.prisma.dataSource.create({
      data: {
        name: input.name,
        kind: input.kind,
        configJson: (input.configJson ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async update(id: string, input: UpdateDataSourceInput) {
    await this.get(id);
    return this.prisma.dataSource.update({
      where: { id },
      data: {
        name: input.name,
        kind: input.kind,
        configJson: input.configJson as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async softDelete(id: string) {
    await this.get(id);
    return this.prisma.dataSource.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
