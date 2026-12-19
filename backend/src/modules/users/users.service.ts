import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { DataSource, In, Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { RoleCode } from '../../common/constants/domain.constants';
import { AuditService } from '../audit/audit.service';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import {
  BusinessUnitAccessDto,
  ChangePasswordDto,
  CreateStaffAssignmentDto,
  CreateUserDto,
  UpdateStaffAssignmentDto,
  UpdateUserDto,
} from './dto/user.dto';
import { RoleEntity } from './entities/role.entity';
import { StaffAssignmentEntity } from './entities/staff-assignment.entity';
import { UserBusinessUnitAccessEntity } from './entities/user-business-unit-access.entity';
import { UserEntity } from './entities/user.entity';

export interface SafeUserView {
  id: string;
  username: string;
  fullName: string;
  isActive: boolean;
  roles: Array<{ code: string; name: string }>;
  permissions: string[];
  businessUnitAccess: Array<{
    businessUnitId: string;
    businessUnitCode: string;
    businessUnitName: string;
    canRead: boolean;
    canWrite: boolean;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(RoleEntity)
    private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(BusinessUnitEntity)
    private readonly buRepo: Repository<BusinessUnitEntity>,
    @InjectRepository(StaffAssignmentEntity)
    private readonly staffRepo: Repository<StaffAssignmentEntity>,
    private readonly auditService: AuditService,
  ) {}

  toAuthenticatedUser(user: UserEntity): AuthenticatedUser {
    const roles = (user.roles ?? []).map((r) => r.code);
    const permSet = new Set<string>();
    for (const role of user.roles ?? []) {
      for (const perm of role.permissions ?? []) {
        permSet.add(perm.code);
      }
    }

    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      isActive: user.isActive,
      roles,
      permissions: Array.from(permSet).sort(),
      businessUnitAccess: (user.businessUnitAccess ?? []).map((access) => ({
        businessUnitId: access.businessUnitId,
        businessUnitCode: access.businessUnit?.code ?? '',
        canRead: access.canRead,
        canWrite: access.canWrite,
      })),
    };
  }

  toSafeUserView(user: UserEntity): SafeUserView {
    const authUser = this.toAuthenticatedUser(user);
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      isActive: user.isActive,
      roles: (user.roles ?? []).map((r) => ({ code: r.code, name: r.name })),
      permissions: authUser.permissions,
      businessUnitAccess: (user.businessUnitAccess ?? []).map((a) => ({
        businessUnitId: a.businessUnitId,
        businessUnitCode: a.businessUnit?.code ?? '',
        businessUnitName: a.businessUnit?.name ?? '',
        canRead: a.canRead,
        canWrite: a.canWrite,
      })),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async findByUsernameWithPassword(username: string): Promise<UserEntity | null> {
    const normalized = username.trim().toLowerCase();
    return this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .leftJoinAndSelect('user.roles', 'role')
      .leftJoinAndSelect('role.permissions', 'permission')
      .leftJoinAndSelect('user.businessUnitAccess', 'buAccess')
      .leftJoinAndSelect('buAccess.businessUnit', 'businessUnit')
      .where('LOWER(user.username) = :username', { username: normalized })
      .getOne();
  }

  async getAuthenticatedUserById(userId: string): Promise<AuthenticatedUser | null> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: [
        'roles',
        'roles.permissions',
        'businessUnitAccess',
        'businessUnitAccess.businessUnit',
      ],
    });
    if (!user) {
      return null;
    }
    return this.toAuthenticatedUser(user);
  }

  async listUsers(): Promise<SafeUserView[]> {
    const users = await this.userRepo.find({
      relations: [
        'roles',
        'roles.permissions',
        'businessUnitAccess',
        'businessUnitAccess.businessUnit',
      ],
      order: { createdAt: 'ASC' },
    });
    return users.map((u) => this.toSafeUserView(u));
  }

  async listRoles(): Promise<
    Array<{ id: string; code: string; name: string; description: string | null }>
  > {
    const roles = await this.roleRepo.find({ order: { code: 'ASC' } });
    return roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
    }));
  }

  private async resolveBusinessUnitAccess(
    dtos: BusinessUnitAccessDto[] | undefined,
    roles: RoleCode[],
  ): Promise<UserBusinessUnitAccessEntity[]> {
    const allUnits = await this.buRepo.find();
    const byCode = new Map(allUnits.map((u) => [u.code, u]));

    if (!dtos || dtos.length === 0) {
      const isAdmin = roles.includes(RoleCode.ADMIN);
      const isStaff = roles.includes(RoleCode.STAFF);
      return allUnits.map((bu) => {
        const entity = new UserBusinessUnitAccessEntity();
        entity.businessUnitId = bu.id;
        entity.businessUnit = bu;
        entity.canRead = true;
        entity.canWrite = isAdmin || isStaff;
        return entity;
      });
    }

    const result: UserBusinessUnitAccessEntity[] = [];
    for (const dto of dtos) {
      const bu = byCode.get(dto.businessUnitCode);
      if (!bu) {
        throw new BadRequestException(`Unknown business unit code "${dto.businessUnitCode}".`);
      }
      const entity = new UserBusinessUnitAccessEntity();
      entity.businessUnitId = bu.id;
      entity.businessUnit = bu;
      entity.canRead = dto.canRead;
      entity.canWrite = dto.canWrite;
      result.push(entity);
    }
    return result;
  }

  async createUser(dto: CreateUserDto, actor: AuthenticatedUser): Promise<SafeUserView> {
    const normalizedUsername = dto.username.trim().toLowerCase();
    const existing = await this.userRepo.findOne({ where: { username: normalizedUsername } });
    if (existing) {
      throw new ConflictException(`Username "${normalizedUsername}" is already in use.`);
    }

    const roles = await this.roleRepo.find({ where: { code: In(dto.roles) } });
    if (roles.length !== new Set(dto.roles).size) {
      throw new BadRequestException('One or more requested roles do not exist.');
    }

    const buAccess = await this.resolveBusinessUnitAccess(dto.businessUnitAccess, dto.roles);
    const passwordHash = await bcrypt.hash(dto.password, 12);

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(UserEntity);
      const user = repo.create({
        username: normalizedUsername,
        fullName: dto.fullName.trim(),
        passwordHash,
        isActive: true,
        roles,
        businessUnitAccess: buAccess,
      });
      const persisted = await repo.save(user);

      await this.auditService.record(
        {
          entityType: 'USER',
          entityId: persisted.id,
          action: 'USER_CREATED',
          actorUserId: actor.id,
          afterState: {
            username: persisted.username,
            fullName: persisted.fullName,
            roles: roles.map((r) => r.code),
            isActive: persisted.isActive,
          },
        },
        manager,
      );

      return persisted;
    });

    const reloaded = await this.userRepo.findOneOrFail({
      where: { id: saved.id },
      relations: [
        'roles',
        'roles.permissions',
        'businessUnitAccess',
        'businessUnitAccess.businessUnit',
      ],
    });
    return this.toSafeUserView(reloaded);
  }

  async updateUser(
    userId: string,
    dto: UpdateUserDto,
    actor: AuthenticatedUser,
  ): Promise<SafeUserView> {
    const existing = await this.userRepo.findOne({
      where: { id: userId },
      relations: [
        'roles',
        'roles.permissions',
        'businessUnitAccess',
        'businessUnitAccess.businessUnit',
      ],
    });
    if (!existing) {
      throw new NotFoundException('User not found.');
    }

    if (userId === actor.id && dto.isActive === false) {
      throw new BadRequestException('Administrators cannot deactivate their own active account.');
    }

    const beforeState = {
      fullName: existing.fullName,
      isActive: existing.isActive,
      roles: existing.roles.map((r) => r.code),
    };

    if (dto.fullName !== undefined) {
      existing.fullName = dto.fullName.trim();
    }
    if (dto.isActive !== undefined) {
      existing.isActive = dto.isActive;
    }
    if (dto.roles !== undefined) {
      const roles = await this.roleRepo.find({ where: { code: In(dto.roles) } });
      if (roles.length !== new Set(dto.roles).size) {
        throw new BadRequestException('One or more requested roles do not exist.');
      }
      existing.roles = roles;
    }

    await this.dataSource.transaction(async (manager) => {
      if (dto.businessUnitAccess !== undefined) {
        await manager.delete(UserBusinessUnitAccessEntity, { userId: existing.id });
        const roleCodes = existing.roles.map((r) => r.code as RoleCode);
        const newAccess = await this.resolveBusinessUnitAccess(dto.businessUnitAccess, roleCodes);
        for (const row of newAccess) {
          row.userId = existing.id;
        }
        existing.businessUnitAccess = newAccess;
      }

      await manager.getRepository(UserEntity).save(existing);

      await this.auditService.record(
        {
          entityType: 'USER',
          entityId: existing.id,
          action: 'USER_UPDATED',
          actorUserId: actor.id,
          beforeState,
          afterState: {
            fullName: existing.fullName,
            isActive: existing.isActive,
            roles: existing.roles.map((r) => r.code),
          },
        },
        manager,
      );
    });

    const reloaded = await this.userRepo.findOneOrFail({
      where: { id: existing.id },
      relations: [
        'roles',
        'roles.permissions',
        'businessUnitAccess',
        'businessUnitAccess.businessUnit',
      ],
    });
    return this.toSafeUserView(reloaded);
  }

  async changePassword(
    targetUserId: string,
    dto: ChangePasswordDto,
    actor: AuthenticatedUser,
    isSelfChange: boolean,
  ): Promise<{ message: string }> {
    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: targetUserId })
      .getOne();

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    if (isSelfChange) {
      if (!dto.currentPassword) {
        throw new BadRequestException('Current password is required.');
      }
      const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
      if (!matches) {
        throw new BadRequestException('Current password is incorrect.');
      }
    }

    const newHash = await bcrypt.hash(dto.newPassword, 12);

    await this.dataSource.transaction(async (manager) => {
      await manager.update(UserEntity, { id: user.id }, { passwordHash: newHash });
      await this.auditService.record(
        {
          entityType: 'USER',
          entityId: user.id,
          action: isSelfChange ? 'PASSWORD_CHANGED_SELF' : 'PASSWORD_RESET_BY_ADMIN',
          actorUserId: actor.id,
        },
        manager,
      );
    });

    return { message: 'Password updated successfully.' };
  }

  async listStaffAssignments(): Promise<StaffAssignmentEntity[]> {
    return this.staffRepo.find({
      relations: ['businessUnit'],
      order: { displayName: 'ASC' },
    });
  }

  async createStaffAssignment(
    dto: CreateStaffAssignmentDto,
    actor: AuthenticatedUser,
  ): Promise<StaffAssignmentEntity> {
    let businessUnitId: string | null = null;
    if (dto.businessUnitCode) {
      const bu = await this.buRepo.findOne({ where: { code: dto.businessUnitCode } });
      if (!bu) {
        throw new BadRequestException(`Unknown business unit "${dto.businessUnitCode}".`);
      }
      businessUnitId = bu.id;
    }

    if (dto.userId) {
      const linkedUser = await this.userRepo.findOne({ where: { id: dto.userId } });
      if (!linkedUser) {
        throw new BadRequestException('Linked user account not found.');
      }
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(StaffAssignmentEntity);
      const created = repo.create({
        userId: dto.userId ?? null,
        displayName: dto.displayName.trim(),
        businessUnitId,
        responsibility: dto.responsibility.trim(),
        notes: dto.notes?.trim() ?? null,
        isActive: true,
      });
      const persisted = await repo.save(created);

      await this.auditService.record(
        {
          entityType: 'STAFF_ASSIGNMENT',
          entityId: persisted.id,
          action: 'STAFF_ASSIGNMENT_CREATED',
          actorUserId: actor.id,
          businessUnitId,
          afterState: {
            displayName: persisted.displayName,
            responsibility: persisted.responsibility,
            userId: persisted.userId,
          },
        },
        manager,
      );

      return persisted;
    });

    return this.staffRepo.findOneOrFail({
      where: { id: saved.id },
      relations: ['businessUnit'],
    });
  }

  async updateStaffAssignment(
    id: string,
    dto: UpdateStaffAssignmentDto,
    actor: AuthenticatedUser,
  ): Promise<StaffAssignmentEntity> {
    const existing = await this.staffRepo.findOne({
      where: { id },
      relations: ['businessUnit'],
    });
    if (!existing) {
      throw new NotFoundException('Staff assignment not found.');
    }

    const beforeState = {
      displayName: existing.displayName,
      responsibility: existing.responsibility,
      isActive: existing.isActive,
      businessUnitId: existing.businessUnitId,
    };

    if (dto.displayName !== undefined) existing.displayName = dto.displayName.trim();
    if (dto.responsibility !== undefined) existing.responsibility = dto.responsibility.trim();
    if (dto.notes !== undefined) existing.notes = dto.notes?.trim() ?? null;
    if (dto.isActive !== undefined) existing.isActive = dto.isActive;
    if (dto.userId !== undefined) existing.userId = dto.userId;

    if (dto.businessUnitCode !== undefined) {
      if (dto.businessUnitCode === null) {
        existing.businessUnitId = null;
        existing.businessUnit = null;
      } else {
        const bu = await this.buRepo.findOne({ where: { code: dto.businessUnitCode } });
        if (!bu) {
          throw new BadRequestException(`Unknown business unit "${dto.businessUnitCode}".`);
        }
        existing.businessUnitId = bu.id;
        existing.businessUnit = bu;
      }
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(StaffAssignmentEntity).save(existing);
      await this.auditService.record(
        {
          entityType: 'STAFF_ASSIGNMENT',
          entityId: existing.id,
          action: 'STAFF_ASSIGNMENT_UPDATED',
          actorUserId: actor.id,
          businessUnitId: existing.businessUnitId,
          beforeState,
          afterState: {
            displayName: existing.displayName,
            responsibility: existing.responsibility,
            isActive: existing.isActive,
            businessUnitId: existing.businessUnitId,
          },
        },
        manager,
      );
    });

    return this.staffRepo.findOneOrFail({
      where: { id: existing.id },
      relations: ['businessUnit'],
    });
  }
}
