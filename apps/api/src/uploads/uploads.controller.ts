import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { UploadsService } from './uploads.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import type { Request } from 'express';
import type { User, Role, RoleAssignment } from '@prisma/client';

type AuthedRequest = Request & {
  user: User & { roleAssignments: (RoleAssignment & { role: Role })[] };
};

@ApiTags('uploads')
@Controller('uploads')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class UploadsController {
  constructor(private readonly svc: UploadsService) {}

  @Get()
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  list() {
    return this.svc.list();
  }

  @Get(':id')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  status(@Param('id') id: string) {
    return this.svc.getStatus(id);
  }

  @Post(':id/reprocess')
  @Permissions(PermissionCode.UPLOAD_CREATE)
  reprocess(@Param('id') id: string) {
    return this.svc.reprocess(id);
  }

  @Post()
  @Permissions(PermissionCode.UPLOAD_CREATE)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 300 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        dataSourceId: { type: 'string' },
        paymentGateway: { type: 'string' },
      },
      required: ['file', 'dataSourceId'],
    },
  })
  upload(@Req() req: AuthedRequest, @UploadedFile() file: Express.Multer.File) {
    const body = req.body as { dataSourceId?: string; paymentGateway?: string };
    const dataSourceId = body.dataSourceId;
    if (!file) throw new BadRequestException('file is required');
    if (!dataSourceId) throw new BadRequestException('dataSourceId is required');
    return this.svc.saveUpload(file, dataSourceId, req.user.id, body.paymentGateway);
  }
}
