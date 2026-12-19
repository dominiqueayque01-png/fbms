import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { BusinessUnitCode, REALTIME_EVENTS } from '../../common/constants/domain.constants';
import { mulMoney, toDecimal } from '../../common/decimal/money.util';
import { getManilaBusinessDate } from '../../common/time/manila-time.util';
import { runInTransaction } from '../../common/transactions/transaction-runner';
import { AuditService } from '../audit/audit.service';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { InventoryItemEntity } from '../products/entities/inventory-item.entity';
import {
  InventoryMovementEntity,
  InventoryMovementType,
} from '../products/entities/inventory-movement.entity';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateInternalConsumptionDto } from './dto/internal-consumption.dto';
import {
  InternalAccountingClassification,
  InternalConsumptionEntity,
  InternalDestinationPurpose,
} from './entities/internal-consumption.entity';

function classifyPurpose(purpose: InternalDestinationPurpose): InternalAccountingClassification {
  switch (purpose) {
    case InternalDestinationPurpose.KARINDERYA_COOKING:
      return InternalAccountingClassification.INGREDIENT_COST;
    case InternalDestinationPurpose.KARINDERYA_CLEANING:
      return InternalAccountingClassification.OPERATING_EXPENSE;
    case InternalDestinationPurpose.HOUSEHOLD_WITHDRAWAL:
      return InternalAccountingClassification.OWNER_WITHDRAWAL;
    default:
      return InternalAccountingClassification.OTHER;
  }
}

@Injectable()
export class InternalConsumptionService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(InternalConsumptionEntity)
    private readonly icRepo: Repository<InternalConsumptionEntity>,
    private readonly auditService: AuditService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  list(startDate?: string, endDate?: string): Promise<InternalConsumptionEntity[]> {
    const qb = this.icRepo
      .createQueryBuilder('ic')
      .leftJoinAndSelect('ic.sourceBusinessUnit', 'sourceBu')
      .leftJoinAndSelect('ic.destinationBusinessUnit', 'destBu')
      .leftJoinAndSelect('ic.inventoryItem', 'item')
      .leftJoinAndSelect('item.baseUnit', 'baseUnit')
      .leftJoinAndSelect('ic.responsibleStaff', 'staff')
      .orderBy('ic.consumptionDate', 'DESC')
      .addOrderBy('ic.createdAt', 'DESC')
      .take(100);

    if (startDate) {
      qb.andWhere('ic.consumptionDate >= :startDate', { startDate });
    }
    if (endDate) {
      qb.andWhere('ic.consumptionDate <= :endDate', { endDate });
    }
    return qb.getMany();
  }

  /**
   * Records internal consumption or transfer from Sari-Sari Store / inventory.
   * Deducts source stock WITHOUT creating a customer sale or cash collection.
   */
  async record(
    dto: CreateInternalConsumptionDto,
    actor: AuthenticatedUser,
  ): Promise<InternalConsumptionEntity> {
    const consumptionDate = dto.consumptionDate ?? getManilaBusinessDate();
    const classification = classifyPurpose(dto.destinationPurpose);

    const createdId = await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const item = await manager
        .getRepository(InventoryItemEntity)
        .createQueryBuilder('item')
        .setLock('pessimistic_write')
        .where('item.id = :id', { id: dto.inventoryItemId })
        .getOne();

      if (!item) {
        throw new NotFoundException('Inventory item not found.');
      }

      const sourceBu = await manager
        .getRepository(BusinessUnitEntity)
        .findOneByOrFail({ id: item.businessUnitId });

      let destinationBu: BusinessUnitEntity | null = null;
      if (
        dto.destinationPurpose === InternalDestinationPurpose.KARINDERYA_COOKING ||
        dto.destinationPurpose === InternalDestinationPurpose.KARINDERYA_CLEANING
      ) {
        destinationBu = await manager
          .getRepository(BusinessUnitEntity)
          .findOneByOrFail({ code: BusinessUnitCode.KARINDERYA });
      }

      const unitCostBasis = toDecimal(item.purchaseCost)
        .div(toDecimal(item.conversionFactor))
        .toFixed(4);
      const totalCost = mulMoney(unitCostBasis, dto.quantityBase);
      const qtyStr = new Decimal(dto.quantityBase).toFixed(4);

      const saved = await manager.getRepository(InternalConsumptionEntity).save(
        manager.getRepository(InternalConsumptionEntity).create({
          sourceBusinessUnitId: sourceBu.id,
          destinationBusinessUnitId: destinationBu?.id ?? null,
          destinationPurpose: dto.destinationPurpose,
          accountingClassification: classification,
          inventoryItemId: item.id,
          quantityBase: qtyStr,
          unitCostBasis,
          totalCost,
          consumptionDate,
          responsibleStaffId: dto.responsibleStaffId ?? null,
          notes: dto.notes?.trim() ?? null,
          recordedByUserId: actor.id,
        }),
      );

      // Deduct source stock (TRANSFER_OUT for Karinderya transfer, FAMILY_CONSUMPTION for household)
      const movementType = destinationBu
        ? InventoryMovementType.TRANSFER_OUT
        : InventoryMovementType.FAMILY_CONSUMPTION;

      await manager.getRepository(InventoryMovementEntity).save(
        manager.getRepository(InventoryMovementEntity).create({
          businessUnitId: sourceBu.id,
          inventoryItemId: item.id,
          movementType,
          quantityDeltaBase: new Decimal(dto.quantityBase).negated().toFixed(4),
          unitCostBasis,
          sourceType: 'INTERNAL_CONSUMPTION',
          sourceId: saved.id,
          notes: `${dto.destinationPurpose} (${classification})${dto.notes ? `: ${dto.notes.trim()}` : ''}`,
          createdByUserId: actor.id,
        }),
      );

      await this.auditService.record(
        {
          entityType: 'INTERNAL_CONSUMPTION',
          entityId: saved.id,
          action: 'INTERNAL_CONSUMPTION_RECORDED',
          actorUserId: actor.id,
          businessUnitId: sourceBu.id,
          afterState: {
            itemName: item.name,
            quantityBase: qtyStr,
            destinationPurpose: dto.destinationPurpose,
            accountingClassification: classification,
            totalCost,
          },
        },
        manager,
      );

      afterCommit(() => {
        this.realtimeGateway.emitBusinessUnitEvent(
          sourceBu.code as BusinessUnitCode,
          REALTIME_EVENTS.INVENTORY_UPDATED,
          { entityType: 'INTERNAL_CONSUMPTION', entityId: saved.id },
        );
      });

      return saved.id;
    });

    return this.icRepo.findOneOrFail({
      where: { id: createdId },
      relations: [
        'sourceBusinessUnit',
        'destinationBusinessUnit',
        'inventoryItem',
        'inventoryItem.baseUnit',
        'responsibleStaff',
      ],
    });
  }
}
