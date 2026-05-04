import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'crypto';
import type { Env } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import type { LoginInput, RegisterInput } from '@paymentsx/shared';
import { PermissionCode } from '@paymentsx/shared';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async register(input: RegisterInput) {
    const existing = await this.prisma.user.count();
    const isFirstUser = existing === 0;

    if (!isFirstUser) {
      // In real flow, only admin can register others — simplified: require caller to be admin via separate endpoint
      // For scaffold: block open registration after first user
      throw new ForbiddenException('Use an admin-invited registration after bootstrap');
    }

    const dup = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (dup) throw new ConflictException('Email already registered');

    const passwordHash = await argon2.hash(input.password);
    const roleName = input.roleName ?? 'ADMIN';

    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        roleAssignments: {
          create: {
            role: { connect: { name: roleName } },
          },
        },
      },
      include: { roleAssignments: { include: { role: true } } },
    });

    return this.issueTokens(user.id, user.email);
  }

  /** Admin-only user creation (scaffold). */
  async createUserByAdmin(input: RegisterInput, actorPermissionCodes: string[]) {
    if (!actorPermissionCodes.includes(PermissionCode.ADMIN_USERS)) {
      throw new ForbiddenException();
    }
    const dup = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (dup) throw new ConflictException('Email already registered');
    const passwordHash = await argon2.hash(input.password);
    const roleName = input.roleName ?? 'VIEWER';
    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        roleAssignments: {
          create: { role: { connect: { name: roleName } } },
        },
      },
    });
    return { id: user.id, email: user.email };
  }

  async login(input: LoginInput) {
    const user = await this.prisma.user.findFirst({
      where: { email: input.email, deletedAt: null },
      include: { roleAssignments: { include: { role: true } } },
    });
    if (!user) throw new UnauthorizedException('Invalid credentials');
    const ok = await argon2.verify(user.passwordHash, input.password);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    return this.issueTokens(user.id, user.email);
  }

  async refresh(refreshToken: string) {
    const hash = this.hashToken(refreshToken);
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hash },
      include: { user: true },
    });
    if (!row || row.expiresAt < new Date() || row.user.deletedAt) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    await this.prisma.refreshToken.delete({ where: { id: row.id } });
    return this.issueTokens(row.userId, row.user.email);
  }

  async logout(refreshToken: string) {
    const hash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.deleteMany({ where: { tokenHash: hash } });
    return { ok: true };
  }

  async me(userId: string) {
    return this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        roleAssignments: { include: { role: { select: { name: true, permissions: true } } } },
      },
    });
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async issueTokens(userId: string, email: string) {
    const accessToken = await this.jwt.signAsync(
      { sub: userId, email },
      {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        expiresIn: this.config.get('JWT_ACCESS_EXPIRES', { infer: true }) as string,
      },
    );

    const rawRefresh = randomBytes(48).toString('hex');
    const refreshHash = this.hashToken(rawRefresh);
    const refreshDays = 7;
    const expiresAt = new Date(Date.now() + refreshDays * 86400000);

    await this.prisma.refreshToken.create({
      data: { userId, tokenHash: refreshHash, expiresAt },
    });

    return { accessToken, refreshToken: rawRefresh, expiresIn: this.config.get('JWT_ACCESS_EXPIRES', { infer: true }) };
  }
}
