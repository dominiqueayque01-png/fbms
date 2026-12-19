import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { BusinessUnitCode, REALTIME_EVENTS } from '../../common/constants/domain.constants';
import { toDecimal, toMoneyString } from '../../common/decimal/money.util';
import { runInTransaction } from '../../common/transactions/transaction-runner';
import { AuditService } from '../audit/audit.service';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateProductDto, RestockProductDto, UpdateProductDto } from './dto/product.dto';
import { InventoryItemEntity, InventoryItemKind } from './entities/inventory-item.entity';
import {
  InventoryMovementEntity,
  InventoryMovementType,
} from './entities/inventory-movement.entity';
import { UnitOfMeasureEntity } from './entities/unit-of-measure.entity';

export interface ProductWithStockView extends InventoryItemEntity {
  currentStockBase: string;
  isLowStock: boolean;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(BusinessUnitEntity)
    private readonly buRepo: Repository<BusinessUnitEntity>,
    @InjectRepository(UnitOfMeasureEntity)
    private readonly unitRepo: Repository<UnitOfMeasureEntity>,
    @InjectRepository(InventoryItemEntity)
    private readonly itemRepo: Repository<InventoryItemEntity>,
    @InjectRepository(InventoryMovementEntity)
    private readonly movementRepo: Repository<InventoryMovementEntity>,
    private readonly auditService: AuditService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  listUnits(): Promise<UnitOfMeasureEntity[]> {
    return this.unitRepo.find({ order: { code: 'ASC' } });
  }

  async getStockMap(itemIds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    if (itemIds.length === 0) {
      return map;
    }

    const rows = await this.movementRepo
      .createQueryBuilder('m')
      .select('m.inventoryItemId', 'itemId')
      .addSelect('COALESCE(SUM(m.quantityDeltaBase), 0)', 'stock')
      .where('m.inventoryItemId IN (:...ids)', { ids: itemIds })
      .groupBy('m.inventoryItemId')
      .getRawMany<{ itemId: string; stock: string }>();

    for (const row of rows) {
      map.set(row.itemId, new Decimal(row.stock || 0).toFixed(4));
    }
    return map;
  }

  async listProducts(options?: {
    businessUnitCode?: BusinessUnitCode;
    includeInactive?: boolean;
  }): Promise<ProductWithStockView[]> {
    const qb = this.itemRepo
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.baseUnit', 'baseUnit')
      .leftJoinAndSelect('item.purchaseUnit', 'purchaseUnit')
      .leftJoinAndSelect('item.businessUnit', 'businessUnit')
      .orderBy('item.name', 'ASC');

    if (options?.businessUnitCode) {
      qb.andWhere('businessUnit.code = :buCode', { buCode: options.businessUnitCode });
    }
    if (!options?.includeInactive) {
      qb.andWhere('item.isActive = true');
    }

    const items = await qb.getMany();
    const stockMap = await this.getStockMap(items.map((i) => i.id));

    return items.map((item) => {
      const currentStockBase = stockMap.get(item.id) ?? '0.0000';
      const isLowStock = new Decimal(currentStockBase).lte(new Decimal(item.reorderLevel));
      return {
        ...item,
        currentStockBase,
        isLowStock,
      };
    });
  }

  async createProduct(
    dto: CreateProductDto,
    actor: AuthenticatedUser,
  ): Promise<ProductWithStockView> {
    const bu = await this.buRepo.findOne({ where: { code: dto.businessUnitCode } });
    if (!bu) {
      throw new BadRequestException(`Unknown business unit "${dto.businessUnitCode}".`);
    }

    const baseUnit = await this.unitRepo.findOne({ where: { code: dto.baseUnitCode } });
    const purchaseUnit = await this.unitRepo.findOne({ where: { code: dto.purchaseUnitCode } });
    if (!baseUnit || !purchaseUnit) {
      throw new BadRequestException('Invalid baseUnitCode or purchaseUnitCode.');
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(InventoryItemEntity);
      const item = await repo.save(
        repo.create({
          businessUnitId: bu.id,
          itemKind: dto.itemKind ?? InventoryItemKind.MERCHANDISE,
          name: dto.name.trim(),
          category: dto.category?.trim() ?? null,
          baseUnitId: baseUnit.id,
          purchaseUnitId: purchaseUnit.id,
          conversionFactor: new Decimal(dto.conversionFactor).toFixed(4),
          purchaseCost: toMoneyString(dto.purchaseCost),
          sellingPrice: toMoneyString(dto.sellingPrice),
          reorderLevel: new Decimal(dto.reorderLevel ?? 0).toFixed(4),
          expiryDate: dto.expiryDate ?? null,
          isActive: true,
        }),
      );

      await this.auditService.record(
        {
          entityType: 'INVENTORY_ITEM',
          entityId: item.id,
          action: 'PRODUCT_CREATED',
          actorUserId: actor.id,
          businessUnitId: bu.id,
          afterState: {
            name: item.name,
            conversionFactor: item.conversionFactor,
            sellingPrice: item.sellingPrice,
          },
        },
        manager,
      );

      return item;
    });

    const reloaded = await this.itemRepo.findOneOrFail({
      where: { id: saved.id },
      relations: ['baseUnit', 'purchaseUnit', 'businessUnit'],
    });
    return {
      ...reloaded,
      currentStockBase: '0.0000',
      isLowStock: new Decimal(0).lte(new Decimal(reloaded.reorderLevel)),
    };
  }

  async updateProduct(
    id: string,
    dto: UpdateProductDto,
    actor: AuthenticatedUser,
  ): Promise<ProductWithStockView> {
    const existing = await this.itemRepo.findOne({
      where: { id },
      relations: ['baseUnit', 'purchaseUnit', 'businessUnit'],
    });
    if (!existing) {
      throw new NotFoundException('Product not found.');
    }

    const beforeState = {
      name: existing.name,
      conversionFactor: existing.conversionFactor,
      purchaseCost: existing.purchaseCost,
      sellingPrice: existing.sellingPrice,
      isActive: existing.isActive,
    };

    if (dto.name !== undefined) existing.name = dto.name.trim();
    if (dto.category !== undefined) existing.category = dto.category?.trim() ?? null;
    if (dto.conversionFactor !== undefined) {
      existing.conversionFactor = new Decimal(dto.conversionFactor).toFixed(4);
    }
    if (dto.purchaseCost !== undefined) existing.purchaseCost = toMoneyString(dto.purchaseCost);
    if (dto.sellingPrice !== undefined) existing.sellingPrice = toMoneyString(dto.sellingPrice);
    if (dto.reorderLevel !== undefined) {
      existing.reorderLevel = new Decimal(dto.reorderLevel).toFixed(4);
    }
    if (dto.expiryDate !== undefined) existing.expiryDate = dto.expiryDate;
    if (dto.isActive !== undefined) existing.isActive = dto.isActive;

    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(InventoryItemEntity).save(existing);
      await this.auditService.record(
        {
          entityType: 'INVENTORY_ITEM',
          entityId: existing.id,
          action: 'PRODUCT_UPDATED',
          actorUserId: actor.id,
          businessUnitId: existing.businessUnitId,
          beforeState,
          afterState: {
            name: existing.name,
            conversionFactor: existing.conversionFactor,
            purchaseCost: existing.purchaseCost,
            sellingPrice: existing.sellingPrice,
            isActive: existing.isActive,
          },
        },
        manager,
      );
    });

    const stockMap = await this.getStockMap([existing.id]);
    const currentStockBase = stockMap.get(existing.id) ?? '0.0000';
    return {
      ...existing,
      currentStockBase,
      isLowStock: new Decimal(currentStockBase).lte(new Decimal(existing.reorderLevel)),
    };
  }

  /**
   * Adds stock in purchase units converted by the product's explicit tingi-tingi
   * conversion factor (e.g. 1 box * 24 = +24 sachets).
   */
  async restockInPurchaseUnits(
    id: string,
    dto: RestockProductDto,
    actor: AuthenticatedUser,
  ): Promise<{ item: ProductWithStockView; addedBaseUnits: string }> {
    const result = await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const item = await manager
        .getRepository(InventoryItemEntity)
        .createQueryBuilder('item')
        .setLock('pessimistic_write')
        .where('item.id = :id', { id })
        .getOne();

      if (!item) {
        throw new NotFoundException('Product not found.');
      }

      const addedBase = toDecimal(dto.purchaseQuantity).times(toDecimal(item.conversionFactor));
      const addedBaseStr = addedBase.toFixed(4);
      const unitCostBase = toDecimal(item.purchaseCost)
        .div(toDecimal(item.conversionFactor))
        .toFixed(4);

      await manager.getRepository(InventoryMovementEntity).save(
        manager.getRepository(InventoryMovementEntity).create({
          businessUnitId: item.businessUnitId,
          inventoryItemId: item.id,
          movementType: InventoryMovementType.PURCHASE_RECEIPT,
          quantityDeltaBase: addedBaseStr,
          unitCostBasis: unitCostBase,
          sourceType: 'RESTOCK',
          notes: dto.notes?.trim() ?? null,
          createdByUserId: actor.id,
        }),
      );

      await this.auditService.record(
        {
          entityType: 'INVENTORY_ITEM',
          entityId: item.id,
          action: 'STOCK_RECEIVED',
          actorUserId: actor.id,
          businessUnitId: item.businessUnitId,
          afterState: {
            purchaseQuantity: dto.purchaseQuantity,
            conversionFactor: item.conversionFactor,
            addedBaseUnits: addedBaseStr,
          },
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

      return { itemId: item.id, addedBaseUnits: addedBaseStr };
    });

    const reloaded = await this.itemRepo.findOneOrFail({
      where: { id: result.itemId },
      relations: ['baseUnit', 'purchaseUnit', 'businessUnit'],
    });
    const stockMap = await this.getStockMap([reloaded.id]);
    const currentStockBase = stockMap.get(reloaded.id) ?? '0.0000';
    return {
      item: {
        ...reloaded,
        currentStockBase,
        isLowStock: new Decimal(currentStockBase).lte(new Decimal(reloaded.reorderLevel)),
      },
      addedBaseUnits: result.addedBaseUnits,
    };
  }
}
