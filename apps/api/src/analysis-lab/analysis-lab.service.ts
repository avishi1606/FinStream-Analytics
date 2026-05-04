import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateAnalysisVersionInput,
  CreateMethodologyInput,
  UpdateMethodologyInput,
} from '@paymentsx/shared';
import { Prisma } from '@prisma/client';

@Injectable()
export class AnalysisLabService {
  constructor(private readonly prisma: PrismaService) {}

  listMethodologies() {
    return this.prisma.analysisMethodology.findMany({
      where: { deletedAt: null },
      orderBy: { metricKey: 'asc' },
      include: {
        currentVersion: true,
        versions: { orderBy: { version: 'desc' }, take: 5 },
      },
    });
  }

  async getMethodology(id: string) {
    const m = await this.prisma.analysisMethodology.findFirst({
      where: { id, deletedAt: null },
      include: {
        versions: { orderBy: { version: 'desc' } },
        currentVersion: true,
        metricDefinitions: { where: { deletedAt: null } },
      },
    });
    if (!m) throw new NotFoundException('Methodology not found');
    return m;
  }

  async createMethodology(input: CreateMethodologyInput, authorId: string) {
    const methodology = await this.prisma.analysisMethodology.create({
      data: {
        metricKey: input.metricKey,
        title: input.title,
        description: input.description,
        rationale: input.rationale,
        isActive: input.isActive ?? true,
      },
    });
    const v = await this.prisma.analysisVersion.create({
      data: {
        methodologyId: methodology.id,
        version: 1,
        authorId,
        notes: 'Initial version',
      },
    });
    return this.prisma.analysisMethodology.update({
      where: { id: methodology.id },
      data: { currentVersionId: v.id },
      include: { currentVersion: true, versions: true },
    });
  }

  async updateMethodology(id: string, input: UpdateMethodologyInput) {
    await this.getMethodology(id);
    return this.prisma.analysisMethodology.update({
      where: { id },
      data: {
        metricKey: input.metricKey,
        title: input.title,
        description: input.description,
        rationale: input.rationale,
        isActive: input.isActive,
      },
    });
  }

  async addVersion(methodologyId: string, input: CreateAnalysisVersionInput, authorId: string) {
    const m = await this.getMethodology(methodologyId);
    const nextVersion = (m.versions[0]?.version ?? 0) + 1;
    const v = await this.prisma.analysisVersion.create({
      data: {
        methodologyId,
        version: nextVersion,
        calculationLogic: input.calculationLogic,
        formula: input.formula,
        inputColumnsJson: (input.inputColumnsJson ?? undefined) as Prisma.InputJsonValue | undefined,
        exclusionsJson: (input.exclusionsJson ?? undefined) as Prisma.InputJsonValue | undefined,
        thresholdsJson: (input.thresholdsJson ?? undefined) as Prisma.InputJsonValue | undefined,
        examplesJson: (input.examplesJson ?? undefined) as Prisma.InputJsonValue | undefined,
        notes: input.notes,
        authorId,
      },
    });
    await this.prisma.analysisMethodology.update({
      where: { id: methodologyId },
      data: { currentVersionId: v.id },
    });
    return v;
  }

  async compareVersions(methodologyId: string, v1: number, v2: number) {
    const m = await this.getMethodology(methodologyId);
    const a = m.versions.find((x) => x.version === v1);
    const b = m.versions.find((x) => x.version === v2);
    if (!a || !b) throw new NotFoundException('Version not found');
    return {
      methodologyId,
      left: a,
      right: b,
      diff: {
        formula: { left: a.formula, right: b.formula },
        calculationLogic: { left: a.calculationLogic, right: b.calculationLogic },
        inputColumnsJson: { left: a.inputColumnsJson, right: b.inputColumnsJson },
        exclusionsJson: { left: a.exclusionsJson, right: b.exclusionsJson },
        thresholdsJson: { left: a.thresholdsJson, right: b.thresholdsJson },
      },
    };
  }

  async setCurrentVersion(methodologyId: string, versionId: string) {
    const v = await this.prisma.analysisVersion.findFirst({
      where: { id: versionId, methodologyId },
    });
    if (!v) throw new NotFoundException('Version not found');
    return this.prisma.analysisMethodology.update({
      where: { id: methodologyId },
      data: { currentVersionId: versionId },
      include: { currentVersion: true },
    });
  }

  async softDeleteMethodology(id: string) {
    await this.getMethodology(id);
    return this.prisma.analysisMethodology.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
