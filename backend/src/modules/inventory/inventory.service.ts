import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { BusinessUnitCode, REALTIME_EVENTS } from '../../common/constants/domain.constants';
import { runInTransaction } from '../../common/transactions/transaction-runner';
import { AuditService } from '../audit/audit.service';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { InventoryItemEntity } from '../products/entities/inventory-item.entity';
import { InventoryMovementEntity } from '../products/entities/inventory-movement.entity';
import { ProductsService, ProductWithStockView } from '../products/products.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateInventoryAdjustmentDto } from './dto/inventory.dto';

@Injectable()
export class InventoryService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(InventoryMovementEntity)
    private readonly movementRepo: Repository<InventoryMovementEntity>,
    private readonly productsService: ProductsService,
    private readonly auditService: AuditService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  async getStockOverview(options?: {
    businessUnitCode?: BusinessUnitCode;
    lowStockOnly?: boolean;
  }): Promise<ProductWithStockView[]> {
    const items = await this.productsService.listProducts({
      businessUnitCode: options?.businessUnitCode,
      includeInactive: false,
    });
    if (options?.lowStockOnly) {
      return items.filter((i) => i.isLowStock);
    }
    return items;
  }

  async listMovements(options?: {
    inventoryItemId?: string;
    businessUnitCode?: BusinessUnitCode;
    limit?: number;
  }): Promise<InventoryMovementEntity[]> {
    const safeLimit = Math.min(Math.max(options?.limit ?? 100, 1), 300);
    const qb = this.movementRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.inventoryItem', 'inventoryItem')
      .leftJoinAndSelect('inventoryItem.baseUnit', 'baseUnit')
      .leftJoinAndSelect('m.businessUnit', 'businessUnit')
      .orderBy('m.occurredAt', 'DESC')
      .take(safeLimit);

    if (options?.inventoryItemId) {
      qb.andWhere('m.inventoryItemId = :itemId', { itemId: options.inventoryItemId });
    }
    if (options?.businessUnitCode) {
      qb.andWhere('businessUnit.code = :buCode', { buCode: options.businessUnitCode });
    }

    return qb.getMany();
  }

  async recordAdjustment(
    dto: CreateInventoryAdjustmentDto,
    actor: AuthenticatedUser,
  ): Promise<InventoryMovementEntity> {
    if (dto.quantityDeltaBase === 0) {
      throw new BadRequestException('quantityDeltaBase cannot be 0.');
    }

    return runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const item = await manager
        .getRepository(InventoryItemEntity)
        .createQueryBuilder('item')
        .setLock('pessimistic_write')
        .where('item.id = :id', { id: dto.inventoryItemId })
        .getOne();

      if (!item) {
        throw new NotFoundException('Inventory item not found.');
      }

      const deltaStr = new Decimal(dto.quantityDeltaBase).toFixed(4);
      const saved = await manager.getRepository(InventoryMovementEntity).save(
        manager.getRepository(InventoryMovementEntity).create({
          businessUnitId: item.businessUnitId,
          inventoryItemId: item.id,
          movementType: dto.movementType,
          quantityDeltaBase: deltaStr,
          sourceType: 'MANUAL_ADJUSTMENT',
          notes: dto.reason.trim(),
          createdByUserId: actor.id,
        }),
      );

      await this.auditService.record(
        {
          entityType: 'INVENTORY_MOVEMENT',
          entityId: saved.id,
          action: `INVENTORY_${dto.movementType}`,
          actorUserId: actor.id,
          businessUnitId: item.businessUnitId,
          afterState: {
            inventoryItemId: item.id,
            itemName: item.name,
            quantityDeltaBase: deltaStr,
            movementType: dto.movementType,
          },
          reason: dto.reason.trim(),
        },
        manager,
      );

      const bu = await manager
        .getRepository(BusinessUnitEntity)
        .findOneByOrFail({ id: item.businessUnitId });

      afterCommit(() => {
        this.realtimeGateway.emitBusinessUnitEvent(
          bu.code as BusinessUnitCode,
          REALTIME_EVENTS.INVENTORY_UPDATED,
          { entityType: 'INVENTORY_ITEM', entityId: item.id },
        );
      });

      return saved;
    });
  }
}
