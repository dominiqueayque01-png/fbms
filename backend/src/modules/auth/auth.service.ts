import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AuditService } from '../audit/audit.service';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';

export interface LoginResponse {
  accessToken: string;
  user: AuthenticatedUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  async login(dto: LoginDto, ipAddress?: string): Promise<LoginResponse> {
    const user = await this.usersService.findByUsernameWithPassword(dto.username);

    if (!user || !user.isActive) {
      await this.auditService.record({
        entityType: 'AUTH',
        action: 'LOGIN_FAILED',
        afterState: { username: dto.username.trim().toLowerCase(), reason: 'invalid_or_inactive' },
        ipAddress: ipAddress ?? null,
      });
      throw new UnauthorizedException('Invalid username or password.');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      await this.auditService.record({
        entityType: 'AUTH',
        entityId: user.id,
        action: 'LOGIN_FAILED',
        actorUserId: user.id,
        afterState: { username: user.username, reason: 'bad_password' },
        ipAddress: ipAddress ?? null,
      });
      throw new UnauthorizedException('Invalid username or password.');
    }

    const authenticatedUser = this.usersService.toAuthenticatedUser(user);
    const accessToken = await this.jwtService.signAsync({
      sub: authenticatedUser.id,
      username: authenticatedUser.username,
    });

    await this.auditService.record({
      entityType: 'AUTH',
      entityId: user.id,
      action: 'LOGIN_SUCCESS',
      actorUserId: user.id,
      ipAddress: ipAddress ?? null,
    });

    return {
      accessToken,
      user: authenticatedUser,
    };
  }

  async logout(actor: AuthenticatedUser, ipAddress?: string): Promise<{ message: string }> {
    await this.auditService.record({
      entityType: 'AUTH',
      entityId: actor.id,
      action: 'LOGOUT',
      actorUserId: actor.id,
      ipAddress: ipAddress ?? null,
    });
    return { message: 'Logged out successfully.' };
  }
}
