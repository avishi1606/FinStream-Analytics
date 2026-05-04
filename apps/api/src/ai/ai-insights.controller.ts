import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AiInsightsService } from './ai-insights.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import { aiChatRequestSchema } from '@paymentsx/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import type { Request } from 'express';
import type { User, Role, RoleAssignment } from '@prisma/client';

type AuthedRequest = Request & {
  user: User & { roleAssignments: (RoleAssignment & { role: Role })[] };
};

@ApiTags('ai-insights')
@Controller('ai-insights')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AiInsightsController {
  constructor(private readonly svc: AiInsightsService) {}

  @Post('chat')
  @Permissions(PermissionCode.AI_RUN)
  chat(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(aiChatRequestSchema)) body: Parameters<AiInsightsService['chat']>[0],
  ) {
    return this.svc.chat(body, req.user.id);
  }

  @Get()
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  list() {
    return this.svc.list();
  }

  @Get(':id')
  @Permissions(PermissionCode.DASHBOARD_VIEW)
  get(@Param('id') id: string) {
    return this.svc.get(id);
  }
}
