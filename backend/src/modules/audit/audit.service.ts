import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditLogEntity } from './entities/audit-log.entity';

export interface RecordAuditInput {
  entityType: string;
  entityId?: string | null;
  action: string;
  actorUserId?: string | null;
  businessUnitId?: string | null;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  reason?: string | null;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLogEntity)
    private readonly auditRepo: Repository<AuditLogEntity>,
  ) {}

  async record(input: RecordAuditInput, manager?: EntityManager): Promise<AuditLogEntity> {
    const repo = manager ? manager.getRepository(AuditLogEntity) : this.auditRepo;
    const entry = repo.create({
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      action: input.action,
      actorUserId: input.actorUserId ?? null,
      businessUnitId: input.businessUnitId ?? null,
      beforeState: input.beforeState ?? null,
      afterState: input.afterState ?? null,
      reason: input.reason ?? null,
      ipAddress: input.ipAddress ?? null,
    });
    return repo.save(entry);
  }

  async findRecent(limit = 50, entityType?: string): Promise<AuditLogEntity[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    const qb = this.auditRepo
      .createQueryBuilder('audit')
      .orderBy('audit.createdAt', 'DESC')
      .take(safeLimit);

    if (entityType) {
      qb.where('audit.entityType = :entityType', { entityType });
    }

    return qb.getMany();
  }
}
