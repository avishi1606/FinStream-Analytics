import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { loginSchema, refreshSchema, registerSchema } from '@paymentsx/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionCode } from '@paymentsx/shared';
import type { Request } from 'express';
import type { User, Role, RoleAssignment } from '@prisma/client';

type AuthedRequest = Request & {
  user: User & { roleAssignments: (RoleAssignment & { role: Role })[] };
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(@Body(new ZodValidationPipe(registerSchema)) body: Parameters<AuthService['register']>[0]) {
    return this.auth.register(body);
  }

  @Post('admin/users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Permissions(PermissionCode.ADMIN_USERS)
  @ApiBearerAuth()
  createUser(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(registerSchema)) body: Parameters<AuthService['createUserByAdmin']>[0],
  ) {
    const perms = req.user.roleAssignments.flatMap((a) => a.role.permissions);
    return this.auth.createUserByAdmin(body, perms);
  }

  @Post('login')
  login(@Body(new ZodValidationPipe(loginSchema)) body: Parameters<AuthService['login']>[0]) {
    return this.auth.login(body);
  }

  @Post('refresh')
  refresh(@Body(new ZodValidationPipe(refreshSchema)) body: { refreshToken: string }) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  logout(@Body(new ZodValidationPipe(refreshSchema)) body: { refreshToken: string }) {
    return this.auth.logout(body.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  me(@Req() req: AuthedRequest) {
    return this.auth.me(req.user.id);
  }
}
