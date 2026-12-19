import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import {
  BusinessUnitCode,
  REALTIME_EVENTS,
  RoleCode,
} from '../../common/constants/domain.constants';
import { getManilaBusinessDate } from '../../common/time/manila-time.util';
import { runInTransaction } from '../../common/transactions/transaction-runner';
import { AuditService } from '../audit/audit.service';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { UnitOfMeasureEntity } from '../products/entities/unit-of-measure.entity';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateProductionAdjustmentDto, CreateProductionBatchDto } from './dto/production.dto';
import {
  ProductionAdjustmentEntity,
  ProductionAdjustmentType,
} from './entities/production-adjustment.entity';
import { ProductionBatchEntity } from './entities/production-batch.entity';

export interface ProductionBatchView extends ProductionBatchEntity {
  soldQuantity: string;
  familyConsumptionQuantity: string;
  spoiledQuantity: string;
  otherDeductionQuantity: string;
  remainingQuantity: string;
}

@Injectable()
export class ProductionService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ProductionBatchEntity)
    private readonly batchRepo: Repository<ProductionBatchEntity>,
    private readonly auditService: AuditService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  private computeSummary(batch: ProductionBatchEntity): ProductionBatchView {
    const adjs = batch.adjustments ?? [];
    const sumType = (type: ProductionAdjustmentType): Decimal =>
      adjs
        .filter((a) => a.adjustmentType === type)
        .reduce((acc, a) => acc.plus(new Decimal(a.quantity)), new Decimal(0));

    const produced = new Decimal(batch.quantityProduced);
    const sold = sumType(ProductionAdjustmentType.SOLD);
    const family = sumType(ProductionAdjustmentType.FAMILY_CONSUMPTION);
    const spoiled = sumType(ProductionAdjustmentType.SPOILED);
    const other = sumType(ProductionAdjustmentType.OTHER_DEDUCTION);
    const adminCorr = sumType(ProductionAdjustmentType.ADMIN_CORRECTION);

    const remaining = produced
      .minus(sold)
      .minus(family)
      .minus(spoiled)
      .minus(other)
      .minus(adminCorr);

    return {
      ...batch,
      soldQuantity: sold.toFixed(3),
      familyConsumptionQuantity: family.toFixed(3),
      spoiledQuantity: spoiled.toFixed(3),
      otherDeductionQuantity: other.toFixed(3),
      remainingQuantity: remaining.toFixed(3),
    };
  }

  async listBatches(businessDate?: string): Promise<ProductionBatchView[]> {
    const qb = this.batchRepo
      .createQueryBuilder('batch')
      .leftJoinAndSelect('batch.businessUnit', 'businessUnit')
      .leftJoinAndSelect('batch.operatingPeriod', 'operatingPeriod')
      .leftJoinAndSelect('batch.menuItem', 'menuItem')
      .leftJoinAndSelect('batch.unit', 'unit')
      .leftJoinAndSelect('batch.adjustments', 'adjustments')
      .orderBy('batch.businessDate', 'DESC')
      .addOrderBy('batch.producedAt', 'DESC')
      .take(100);

    if (businessDate) {
      qb.andWhere('batch.businessDate = :businessDate', { businessDate });
    }

    const batches = await qb.getMany();
    return batches.map((b) => this.computeSummary(b));
  }

  async createBatch(
    dto: CreateProductionBatchDto,
    actor: AuthenticatedUser,
  ): Promise<ProductionBatchView> {
    const businessDate = dto.businessDate ?? getManilaBusinessDate();

    const batchId = await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const karinderya = await manager
        .getRepository(BusinessUnitEntity)
        .findOneByOrFail({ code: BusinessUnitCode.KARINDERYA });

      const unit = await manager
        .getRepository(UnitOfMeasureEntity)
        .findOne({ where: { code: dto.unitCode } });
      if (!unit) {
        throw new BadRequestException(`Unknown unit code "${dto.unitCode}".`);
      }

      const saved = await manager.getRepository(ProductionBatchEntity).save(
        manager.getRepository(ProductionBatchEntity).create({
          businessUnitId: karinderya.id,
          operatingPeriodId: dto.operatingPeriodId ?? null,
          menuItemId: dto.menuItemId ?? null,
          productLabel: dto.productLabel.trim(),
          businessDate,
          quantityProduced: new Decimal(dto.quantityProduced).toFixed(3),
          unitId: unit.id,
          notes: dto.notes?.trim() ?? null,
          recordedByUserId: actor.id,
        }),
      );

      await this.auditService.record(
        {
          entityType: 'PRODUCTION_BATCH',
          entityId: saved.id,
          action: 'PRODUCTION_BATCH_CREATED',
          actorUserId: actor.id,
          businessUnitId: karinderya.id,
          afterState: {
            productLabel: saved.productLabel,
            quantityProduced: saved.quantityProduced,
            unit: unit.code,
          },
        },
        manager,
      );

      afterCommit(() => {
        this.realtimeGateway.emitBusinessUnitEvent(
          BusinessUnitCode.KARINDERYA,
          REALTIME_EVENTS.PRODUCTION_UPDATED,
          { entityType: 'PRODUCTION_BATCH', entityId: saved.id },
        );
      });

      return saved.id;
    });

    const reloaded = await this.batchRepo.findOneOrFail({
      where: { id: batchId },
      relations: ['businessUnit', 'operatingPeriod', 'menuItem', 'unit', 'adjustments'],
    });
    return this.computeSummary(reloaded);
  }

  async recordAdjustment(
    batchId: string,
    dto: CreateProductionAdjustmentDto,
    actor: AuthenticatedUser,
  ): Promise<ProductionBatchView> {
    const isAdmin = actor.roles.includes(RoleCode.ADMIN);

    await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const batch = await manager
        .getRepository(ProductionBatchEntity)
        .createQueryBuilder('b')
        .setLock('pessimistic_write')
        .where('b.id = :id', { id: batchId })
        .getOne();

      if (!batch) {
        throw new NotFoundException('Production batch not found.');
      }

      const existingAdjustments = await manager
        .getRepository(ProductionAdjustmentEntity)
        .find({ where: { batchId: batch.id } });
      batch.adjustments = existingAdjustments;

      const currentSummary = this.computeSummary(batch);
      const nextRemaining = new Decimal(currentSummary.remainingQuantity).minus(
        new Decimal(dto.quantity),
      );

      if (nextRemaining.isNegative()) {
        if (dto.adjustmentType !== ProductionAdjustmentType.ADMIN_CORRECTION || !isAdmin) {
          throw new ForbiddenException(
            `Adjustment would result in negative remaining quantity (${nextRemaining.toFixed(
              3,
            )}). Only an Administrator using ADMIN_CORRECTION can approve a negative correction.`,
          );
        }
      }

      await manager.getRepository(ProductionAdjustmentEntity).save(
        manager.getRepository(ProductionAdjustmentEntity).create({
          batchId: batch.id,
          adjustmentType: dto.adjustmentType,
          quantity: new Decimal(dto.quantity).toFixed(3),
          reason: dto.reason?.trim() ?? null,
          approvedByUserId:
            dto.adjustmentType === ProductionAdjustmentType.ADMIN_CORRECTION ? actor.id : null,
          recordedByUserId: actor.id,
        }),
      );

      await this.auditService.record(
        {
          entityType: 'PRODUCTION_BATCH',
          entityId: batch.id,
          action: `PRODUCTION_${dto.adjustmentType}`,
          actorUserId: actor.id,
          businessUnitId: batch.businessUnitId,
          afterState: {
            adjustmentType: dto.adjustmentType,
            quantity: new Decimal(dto.quantity).toFixed(3),
            remainingAfter: nextRemaining.toFixed(3),
          },
          reason: dto.reason?.trim() ?? null,
        },
        manager,
      );

      afterCommit(() => {
        this.realtimeGateway.emitBusinessUnitEvent(
          BusinessUnitCode.KARINDERYA,
          REALTIME_EVENTS.PRODUCTION_UPDATED,
          { entityType: 'PRODUCTION_BATCH', entityId: batch.id },
        );
      });
    });

    const reloaded = await this.batchRepo.findOneOrFail({
      where: { id: batchId },
      relations: ['businessUnit', 'operatingPeriod', 'menuItem', 'unit', 'adjustments'],
    });
    return this.computeSummary(reloaded);
  }
}
