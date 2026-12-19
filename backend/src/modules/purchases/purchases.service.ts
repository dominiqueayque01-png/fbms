import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import {
  AllocationScope,
  BusinessUnitCode,
  REALTIME_EVENTS,
} from '../../common/constants/domain.constants';
import {
  compareMoney,
  mulMoney,
  sumMoney,
  toDecimal,
  toMoneyString,
} from '../../common/decimal/money.util';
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
import {
  CashDirection,
  CashTransactionCategory,
} from '../finance/entities/cash-transaction.entity';
import { FinanceService } from '../finance/finance.service';
import { PaymentMethodEntity } from '../sales/entities/payment-method.entity';
import { PaymentStatus } from '../sales/entities/sale.entity';
import { CreatePurchaseDto, VoidPurchaseDto } from './dto/purchase.dto';
import { PurchaseItemEntity } from './entities/purchase-item.entity';
import { PurchaseEntity, PurchaseRecordStatus } from './entities/purchase.entity';

@Injectable()
export class PurchasesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(PurchaseEntity)
    private readonly purchaseRepo: Repository<PurchaseEntity>,
    private readonly auditService: AuditService,
    private readonly realtimeGateway: RealtimeGateway,
    private readonly financeService: FinanceService,
  ) {}

  async createPurchase(dto: CreatePurchaseDto, actor: AuthenticatedUser): Promise<PurchaseEntity> {
    if (dto.allocationScope === AllocationScope.BUSINESS_UNIT && !dto.businessUnitCode) {
      throw new BadRequestException(
        'businessUnitCode is required when allocationScope is BUSINESS_UNIT.',
      );
    }
    if (dto.allocationScope === AllocationScope.SHARED && dto.businessUnitCode) {
      throw new BadRequestException('businessUnitCode must be omitted for SHARED purchases.');
    }

    const purchaseDate = dto.purchaseDate ?? getManilaBusinessDate();

    const purchaseId = await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      let businessUnit: BusinessUnitEntity | null = null;
      if (dto.businessUnitCode) {
        businessUnit = await manager
          .getRepository(BusinessUnitEntity)
          .findOneByOrFail({ code: dto.businessUnitCode });
      }

      const itemRepo = manager.getRepository(InventoryItemEntity);
      const movementRepo = manager.getRepository(InventoryMovementEntity);
      const purchaseItems: PurchaseItemEntity[] = [];
      const lineTotals: string[] = [];
      const movementQueue: Array<{
        item: InventoryItemEntity;
        baseQtyAdded: string;
        unitCostBase: string;
      }> = [];

      for (const reqItem of dto.items) {
        const invItem = await itemRepo
          .createQueryBuilder('item')
          .setLock('pessimistic_write')
          .where('item.id = :id', { id: reqItem.inventoryItemId })
          .getOne();

        if (!invItem) {
          throw new BadRequestException(`Inventory item "${reqItem.inventoryItemId}" not found.`);
        }

        const factor = toDecimal(invItem.conversionFactor);
        const purchaseQty = toDecimal(reqItem.purchaseQuantity);
        const baseQtyAdded = purchaseQty.times(factor).toFixed(4);
        const unitCost = toMoneyString(reqItem.unitCost);
        const lineTotal = mulMoney(unitCost, reqItem.purchaseQuantity);
        const unitCostBase = toDecimal(unitCost).div(factor).toFixed(4);

        lineTotals.push(lineTotal);

        const pi = new PurchaseItemEntity();
        pi.inventoryItemId = invItem.id;
        pi.purchaseQuantity = purchaseQty.toFixed(4);
        pi.purchaseUnitId = invItem.purchaseUnitId;
        pi.conversionFactorApplied = factor.toFixed(4);
        pi.baseQuantityAdded = baseQtyAdded;
        pi.unitCost = unitCost;
        pi.lineTotal = lineTotal;
        purchaseItems.push(pi);

        // Update latest purchase cost on item
        invItem.purchaseCost = unitCost;
        await itemRepo.save(invItem);

        movementQueue.push({ item: invItem, baseQtyAdded, unitCostBase });
      }

      const totalAmount = sumMoney(lineTotals);
      const amountPaid = dto.amountPaid !== undefined ? toMoneyString(dto.amountPaid) : totalAmount;

      if (compareMoney(amountPaid, totalAmount) > 0) {
        throw new BadRequestException('Amount paid cannot exceed total purchase amount.');
      }

      const paymentStatus =
        compareMoney(amountPaid, totalAmount) >= 0
          ? PaymentStatus.PAID
          : compareMoney(amountPaid, '0.00') > 0
            ? PaymentStatus.PARTIALLY_PAID
            : PaymentStatus.UNPAID;

      const method = await manager.getRepository(PaymentMethodEntity).findOne({
        where: { code: (dto.paymentMethodCode || 'CASH').toUpperCase(), isActive: true },
      });

      const saved = await manager.getRepository(PurchaseEntity).save(
        manager.getRepository(PurchaseEntity).create({
          allocationScope: dto.allocationScope,
          businessUnitId: businessUnit?.id ?? null,
          purchaseDate,
          supplierName: dto.supplierName?.trim() ?? null,
          totalAmount,
          amountPaid,
          paymentStatus,
          paymentMethodId: method?.id ?? null,
          receiptReference: dto.receiptReference?.trim() ?? null,
          notes: dto.notes?.trim() ?? null,
          status: PurchaseRecordStatus.ACTIVE,
          recordedByUserId: actor.id,
          items: purchaseItems,
        }),
      );

      // Record PURCHASE_RECEIPT inventory movements once (even if groceries cover 2+ days)
      for (const m of movementQueue) {
        await movementRepo.save(
          movementRepo.create({
            businessUnitId: m.item.businessUnitId,
            inventoryItemId: m.item.id,
            movementType: InventoryMovementType.PURCHASE_RECEIPT,
            quantityDeltaBase: m.baseQtyAdded,
            unitCostBasis: m.unitCostBase,
            sourceType: 'PURCHASE',
            sourceId: saved.id,
            notes: dto.supplierName
              ? `Purchase from ${dto.supplierName.trim()}`
              : 'Purchase receipt',
            createdByUserId: actor.id,
          }),
        );
      }

      if (compareMoney(amountPaid, '0.00') > 0) {
        await this.financeService.recordCashMovementInTx(manager, {
          allocationScope: saved.allocationScope,
          businessUnitId: saved.businessUnitId,
          direction: CashDirection.OUT,
          category: CashTransactionCategory.PURCHASE_PAYMENT,
          amount: amountPaid,
          sourceType: 'PURCHASE',
          sourceId: saved.id,
          notes: dto.supplierName
            ? `Purchase paid: ${dto.supplierName.trim()}`
            : 'Purchase payment',
          recordedByUserId: actor.id,
        });
      }

      await this.auditService.record(
        {
          entityType: 'PURCHASE',
          entityId: saved.id,
          action: 'PURCHASE_CREATED',
          actorUserId: actor.id,
          businessUnitId: businessUnit?.id ?? null,
          afterState: {
            allocationScope: saved.allocationScope,
            purchaseDate: saved.purchaseDate,
            totalAmount: saved.totalAmount,
            amountPaid: saved.amountPaid,
            itemCount: purchaseItems.length,
          },
        },
        manager,
      );

      afterCommit(() => {
        if (businessUnit) {
          this.realtimeGateway.emitBusinessUnitEvent(
            businessUnit.code as BusinessUnitCode,
            REALTIME_EVENTS.PURCHASE_CREATED,
            { entityType: 'PURCHASE', entityId: saved.id },
          );
          this.realtimeGateway.emitBusinessUnitEvent(
            businessUnit.code as BusinessUnitCode,
            REALTIME_EVENTS.INVENTORY_UPDATED,
            { entityType: 'PURCHASE', entityId: saved.id },
          );
        } else {
          this.realtimeGateway.emitSharedFinanceEvent(REALTIME_EVENTS.PURCHASE_CREATED, {
            entityType: 'PURCHASE',
            entityId: saved.id,
          });
        }
      });

      return saved.id;
    });

    return this.purchaseRepo.findOneOrFail({
      where: { id: purchaseId },
      relations: [
        'businessUnit',
        'paymentMethod',
        'items',
        'items.inventoryItem',
        'items.purchaseUnit',
      ],
    });
  }

  async listPurchases(options?: {
    businessUnitCode?: BusinessUnitCode;
    startDate?: string;
    endDate?: string;
  }): Promise<PurchaseEntity[]> {
    const qb = this.purchaseRepo
      .createQueryBuilder('purchase')
      .leftJoinAndSelect('purchase.businessUnit', 'businessUnit')
      .leftJoinAndSelect('purchase.paymentMethod', 'paymentMethod')
      .leftJoinAndSelect('purchase.items', 'items')
      .leftJoinAndSelect('items.inventoryItem', 'inventoryItem')
      .leftJoinAndSelect('items.purchaseUnit', 'purchaseUnit')
      .orderBy('purchase.purchaseDate', 'DESC')
      .addOrderBy('purchase.createdAt', 'DESC')
      .take(100);

    if (options?.businessUnitCode) {
      qb.andWhere('businessUnit.code = :buCode', { buCode: options.businessUnitCode });
    }
    if (options?.startDate) {
      qb.andWhere('purchase.purchaseDate >= :startDate', { startDate: options.startDate });
    }
    if (options?.endDate) {
      qb.andWhere('purchase.purchaseDate <= :endDate', { endDate: options.endDate });
    }

    return qb.getMany();
  }

  async voidPurchase(
    id: string,
    dto: VoidPurchaseDto,
    actor: AuthenticatedUser,
  ): Promise<PurchaseEntity> {
    await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const purchase = await manager.getRepository(PurchaseEntity).findOne({
        where: { id },
        relations: ['businessUnit', 'items', 'items.inventoryItem'],
      });
      if (!purchase) {
        throw new NotFoundException('Purchase not found.');
      }
      if (purchase.status === PurchaseRecordStatus.VOIDED) {
        throw new BadRequestException('Purchase is already voided.');
      }

      purchase.status = PurchaseRecordStatus.VOIDED;
      purchase.voidReason = dto.reason.trim();
      purchase.voidedByUserId = actor.id;
      purchase.voidedAt = new Date();
      await manager.getRepository(PurchaseEntity).save(purchase);

      const movementRepo = manager.getRepository(InventoryMovementEntity);
      for (const item of purchase.items ?? []) {
        await movementRepo.save(
          movementRepo.create({
            businessUnitId: item.inventoryItem.businessUnitId,
            inventoryItemId: item.inventoryItemId,
            movementType: InventoryMovementType.VOID_REVERSAL,
            quantityDeltaBase: new Decimal(item.baseQuantityAdded).negated().toFixed(4),
            sourceType: 'PURCHASE_VOID',
            sourceId: purchase.id,
            notes: `Purchase void reversal: ${dto.reason.trim()}`,
            createdByUserId: actor.id,
          }),
        );
      }

      await this.auditService.record(
        {
          entityType: 'PURCHASE',
          entityId: purchase.id,
          action: 'PURCHASE_VOIDED',
          actorUserId: actor.id,
          businessUnitId: purchase.businessUnitId,
          beforeState: { status: PurchaseRecordStatus.ACTIVE, totalAmount: purchase.totalAmount },
          afterState: { status: PurchaseRecordStatus.VOIDED },
          reason: dto.reason.trim(),
        },
        manager,
      );

      afterCommit(() => {
        if (purchase.businessUnit) {
          this.realtimeGateway.emitBusinessUnitEvent(
            purchase.businessUnit.code as BusinessUnitCode,
            REALTIME_EVENTS.INVENTORY_UPDATED,
            { entityType: 'PURCHASE', entityId: purchase.id },
          );
        }
      });
    });

    return this.purchaseRepo.findOneOrFail({
      where: { id },
      relations: [
        'businessUnit',
        'paymentMethod',
        'items',
        'items.inventoryItem',
        'items.purchaseUnit',
      ],
    });
  }
}
