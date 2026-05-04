import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AnalysisLabService } from './analysis-lab.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import {
  createAnalysisVersionSchema,
  createMethodologySchema,
  updateMethodologySchema,
} from '@paymentsx/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import type { Request } from 'express';
import type { User, Role, RoleAssignment } from '@prisma/client';

type AuthedRequest = Request & {
  user: User & { roleAssignments: (RoleAssignment & { role: Role })[] };
};

@ApiTags('analysis-lab')
@Controller('analysis-lab')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AnalysisLabController {
  constructor(private readonly svc: AnalysisLabService) {}

  @Get('methodologies')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  list() {
    return this.svc.listMethodologies();
  }

  @Get('methodologies/:id')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  get(@Param('id') id: string) {
    return this.svc.getMethodology(id);
  }

  @Post('methodologies')
  @Permissions(PermissionCode.ANALYSIS_WRITE)
  create(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(createMethodologySchema))
    body: Parameters<AnalysisLabService['createMethodology']>[0],
  ) {
    return this.svc.createMethodology(body, req.user.id);
  }

  @Patch('methodologies/:id')
  @Permissions(PermissionCode.ANALYSIS_WRITE)
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateMethodologySchema))
    body: Parameters<AnalysisLabService['updateMethodology']>[1],
  ) {
    return this.svc.updateMethodology(id, body);
  }

  @Post('methodologies/:id/versions')
  @Permissions(PermissionCode.ANALYSIS_WRITE)
  addVersion(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createAnalysisVersionSchema))
    body: Parameters<AnalysisLabService['addVersion']>[1],
  ) {
    return this.svc.addVersion(id, body, req.user.id);
  }

  @Get('methodologies/:id/compare')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  compare(
    @Param('id') id: string,
    @Query('v1') v1: string,
    @Query('v2') v2: string,
  ) {
    const a = Number(v1);
    const b = Number(v2);
    if (Number.isNaN(a) || Number.isNaN(b)) {
      throw new BadRequestException('Invalid version query params');
    }
    return this.svc.compareVersions(id, a, b);
  }

  @Post('methodologies/:id/current-version')
  @Permissions(PermissionCode.ANALYSIS_WRITE)
  setCurrent(
    @Param('id') id: string,
    @Body() body: { versionId: string },
  ) {
    return this.svc.setCurrentVersion(id, body.versionId);
  }

  @Delete('methodologies/:id')
  @Permissions(PermissionCode.ANALYSIS_WRITE)
  remove(@Param('id') id: string) {
    return this.svc.softDeleteMethodology(id);
  }
}
