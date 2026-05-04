import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateDictionaryEntryInput, UpdateDictionaryEntryInput } from '@paymentsx/shared';

@Injectable()
export class DataDictionaryService {
  constructor(private readonly prisma: PrismaService) {}

  list(sourceId?: string) {
    return this.prisma.dataDictionaryEntry.findMany({
      where: {
        deletedAt: null,
        ...(sourceId ? { dataSourceId: sourceId } : {}),
      },
      orderBy: [{ dataSourceId: 'asc' }, { columnName: 'asc' }],
      include: { dataSource: { select: { id: true, name: true, kind: true } } },
    });
  }

  async get(id: string) {
    const row = await this.prisma.dataDictionaryEntry.findFirst({
      where: { id, deletedAt: null },
      include: { dataSource: true },
    });
    if (!row) throw new NotFoundException('Dictionary entry not found');
    return row;
  }

  create(input: CreateDictionaryEntryInput) {
    return this.prisma.dataDictionaryEntry.create({
      data: {
        dataSourceId: input.dataSourceId,
        columnName: input.columnName,
        dataType: input.dataType,
        description: input.description,
        exampleValues: input.exampleValues ?? [],
        isRequired: input.isRequired,
        notes: input.notes,
        metabaseNotes: input.metabaseNotes,
        gatewayNotes: input.gatewayNotes,
        usedByMetricIds: input.usedByMetricIds ?? [],
      },
    });
  }

  async update(id: string, input: UpdateDictionaryEntryInput) {
    await this.get(id);
    return this.prisma.dataDictionaryEntry.update({
      where: { id },
      data: {
        columnName: input.columnName,
        dataType: input.dataType,
        description: input.description,
        exampleValues: input.exampleValues,
        isRequired: input.isRequired,
        notes: input.notes,
        metabaseNotes: input.metabaseNotes,
        gatewayNotes: input.gatewayNotes,
        usedByMetricIds: input.usedByMetricIds,
      },
    });
  }

  async softDelete(id: string) {
    await this.get(id);
    return this.prisma.dataDictionaryEntry.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
