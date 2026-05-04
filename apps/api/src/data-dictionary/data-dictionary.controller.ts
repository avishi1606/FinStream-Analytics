import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DataDictionaryService } from './data-dictionary.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import {
  createDictionaryEntrySchema,
  updateDictionaryEntrySchema,
} from '@paymentsx/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

@ApiTags('data-dictionary')
@Controller('data-dictionary')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DataDictionaryController {
  constructor(private readonly svc: DataDictionaryService) {}

  @Get()
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  list(@Query('sourceId') sourceId?: string) {
    return this.svc.list(sourceId);
  }

  @Get(':id')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  get(@Param('id') id: string) {
    return this.svc.get(id);
  }

  @Post()
  @Permissions(PermissionCode.DICTIONARY_WRITE)
  create(
    @Body(new ZodValidationPipe(createDictionaryEntrySchema))
    body: Parameters<DataDictionaryService['create']>[0],
  ) {
    return this.svc.create(body);
  }

  @Patch(':id')
  @Permissions(PermissionCode.DICTIONARY_WRITE)
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateDictionaryEntrySchema))
    body: Parameters<DataDictionaryService['update']>[1],
  ) {
    return this.svc.update(id, body);
  }

  @Delete(':id')
  @Permissions(PermissionCode.DICTIONARY_WRITE)
  remove(@Param('id') id: string) {
    return this.svc.softDelete(id);
  }
}
