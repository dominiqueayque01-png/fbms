import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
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
  CashDirection,
  CashTransactionCategory,
} from '../finance/entities/cash-transaction.entity';
import { FinanceService } from '../finance/finance.service';
import {
  addMoney,
  compareMoney,
  mulMoney,
  subMoney,
  sumMoney,
  toDecimal,
  toMoneyString,
} from '../../common/decimal/money.util';
import { getManilaBusinessDate } from '../../common/time/manila-time.util';
import { runInTransaction } from '../../common/transactions/transaction-runner';
import { AuditService } from '../audit/audit.service';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { OperatingPeriodEntity } from '../business-units/entities/operating-period.entity';
import { MenuItemServingEntity } from '../menu/entities/menu-item-serving.entity';
import { InventoryItemEntity } from '../products/entities/inventory-item.entity';
import {
  InventoryMovementEntity,
  InventoryMovementType,
} from '../products/entities/inventory-movement.entity';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  CreateDailySalesSummaryDto,
  CreateKarinderyaSaleDto,
  CreateSariSariSaleDto,
  RecordPaymentDto,
  VoidSaleDto,
} from './dto/sales.dto';
import {
  DailySalesSummaryEntity,
  SummaryReconciliationMode,
  SummaryStatus,
} from './entities/daily-sales-summary.entity';
import { PaymentMethodEntity } from './entities/payment-method.entity';
import { PaymentEntity, PaymentRecordStatus } from './entities/payment.entity';
import { SaleItemEntity } from './entities/sale-item.entity';
import { PaymentStatus, SaleEntity, SaleRecordStatus } from './entities/sale.entity';

export interface SaleView extends SaleEntity {
  totalPaid: string;
  outstandingBalance: string;
  changeGiven?: string;
}

export interface BusinessUnitSalesReport {
  businessUnitCode: string;
  itemizedSalesRevenue: string;
  dailySummarySalesRevenue: string;
  totalSalesRevenue: string;
  totalCollections: string;
  totalOutstandingBalance: string;
  saleCount: number;
  dailySummaryCount: number;
}

@Injectable()
export class SalesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(BusinessUnitEntity)
    private readonly buRepo: Repository<BusinessUnitEntity>,
    @InjectRepository(PaymentMethodEntity)
    private readonly paymentMethodRepo: Repository<PaymentMethodEntity>,
    @InjectRepository(SaleEntity)
    private readonly saleRepo: Repository<SaleEntity>,
    @InjectRepository(DailySalesSummaryEntity)
    private readonly summaryRepo: Repository<DailySalesSummaryEntity>,
    private readonly auditService: AuditService,
    private readonly realtimeGateway: RealtimeGateway,
    private readonly financeService: FinanceService,
  ) {}

  listPaymentMethods(): Promise<PaymentMethodEntity[]> {
    return this.paymentMethodRepo.find({ where: { isActive: true }, order: { code: 'ASC' } });
  }

  private enrichSale(sale: SaleEntity, changeGiven?: string): SaleView {
    const postedPayments = (sale.payments ?? []).filter(
      (p) => p.status === PaymentRecordStatus.POSTED,
    );
    const totalPaid = sumMoney(postedPayments.map((p) => p.amount));
    const outstandingBalance =
      sale.status === SaleRecordStatus.VOIDED ? '0.00' : subMoney(sale.totalAmount, totalPaid);

    return {
      ...sale,
      totalPaid,
      outstandingBalance,
      ...(changeGiven !== undefined ? { changeGiven } : {}),
    };
  }

  private computePaymentStatus(totalAmount: string, totalPaid: string): PaymentStatus {
    if (compareMoney(totalPaid, totalAmount) >= 0) {
      return PaymentStatus.PAID;
    }
    if (compareMoney(totalPaid, '0.00') > 0) {
      return PaymentStatus.PARTIALLY_PAID;
    }
    return PaymentStatus.UNPAID;
  }

  async createKarinderyaSale(
    dto: CreateKarinderyaSaleDto,
    actor: AuthenticatedUser,
  ): Promise<SaleView> {
    const businessDate = dto.businessDate ?? getManilaBusinessDate();

    const { saleId, changeGiven } = await runInTransaction(
      this.dataSource,
      async ({ manager, afterCommit }) => {
        const karinderya = await manager
          .getRepository(BusinessUnitEntity)
          .findOneByOrFail({ code: BusinessUnitCode.KARINDERYA });

        let operatingPeriodId: string | null = null;
        if (dto.operatingPeriodId) {
          const period = await manager.getRepository(OperatingPeriodEntity).findOne({
            where: { id: dto.operatingPeriodId, businessUnitId: karinderya.id },
          });
          if (!period) {
            throw new BadRequestException('Invalid Karinderya operating period.');
          }
          operatingPeriodId = period.id;
        }

        const servingRepo = manager.getRepository(MenuItemServingEntity);
        const saleItems: SaleItemEntity[] = [];
        const lineTotals: string[] = [];

        for (const reqItem of dto.items) {
          const serving = await servingRepo.findOne({
            where: { id: reqItem.menuItemServingId, isActive: true },
            relations: ['menuItem'],
          });
          if (!serving || !serving.menuItem || !serving.menuItem.isActive) {
            throw new BadRequestException(
              `Menu serving "${reqItem.menuItemServingId}" is not available.`,
            );
          }

          const unitPrice = toMoneyString(serving.currentPrice);
          const lineTotal = mulMoney(unitPrice, reqItem.quantity);
          lineTotals.push(lineTotal);

          const saleItem = new SaleItemEntity();
          saleItem.menuItemServingId = serving.id;
          saleItem.inventoryItemId = null;
          saleItem.itemNameSnapshot = serving.menuItem.name;
          saleItem.servingNameSnapshot = serving.servingName;
          saleItem.unitPriceSnapshot = unitPrice;
          saleItem.quantity = new Decimal(reqItem.quantity).toFixed(3);
          saleItem.lineTotal = lineTotal;
          saleItems.push(saleItem);
        }

        const totalAmount = sumMoney(lineTotals);
        const received = toMoneyString(dto.amountReceived);
        const appliedPayment = compareMoney(received, totalAmount) > 0 ? totalAmount : received;
        const change =
          compareMoney(received, totalAmount) > 0 ? subMoney(received, totalAmount) : '0.00';

        const paymentStatus = this.computePaymentStatus(totalAmount, appliedPayment);

        const sale = await manager.getRepository(SaleEntity).save(
          manager.getRepository(SaleEntity).create({
            businessUnitId: karinderya.id,
            operatingPeriodId,
            businessDate,
            customerReference: dto.customerReference?.trim() ?? null,
            totalAmount,
            paymentStatus,
            status: SaleRecordStatus.ACTIVE,
            notes: dto.notes?.trim() ?? null,
            recordedByUserId: actor.id,
            onBehalfOfStaffId: dto.onBehalfOfStaffId ?? null,
            items: saleItems,
          }),
        );

        if (compareMoney(appliedPayment, '0.00') > 0) {
          const method = await manager.getRepository(PaymentMethodEntity).findOne({
            where: { code: (dto.paymentMethodCode || 'CASH').toUpperCase(), isActive: true },
          });
          await manager.getRepository(PaymentEntity).save(
            manager.getRepository(PaymentEntity).create({
              saleId: sale.id,
              paymentMethodId: method?.id ?? null,
              amount: appliedPayment,
              status: PaymentRecordStatus.POSTED,
              recordedByUserId: actor.id,
            }),
          );
          await this.financeService.recordCashMovementInTx(manager, {
            allocationScope: AllocationScope.BUSINESS_UNIT,
            businessUnitId: sale.businessUnitId,
            direction: CashDirection.IN,
            category: CashTransactionCategory.SALE_COLLECTION,
            amount: appliedPayment,
            sourceType: 'SALE',
            sourceId: sale.id,
            notes: 'Sale collection',
            recordedByUserId: actor.id,
          });
        }

        await this.auditService.record(
          {
            entityType: 'SALE',
            entityId: sale.id,
            action: 'KARINDERYA_SALE_CREATED',
            actorUserId: actor.id,
            businessUnitId: karinderya.id,
            afterState: {
              totalAmount,
              amountPaid: appliedPayment,
              paymentStatus,
              itemCount: saleItems.length,
            },
          },
          manager,
        );

        afterCommit(() => {
          this.realtimeGateway.emitBusinessUnitEvent(
            BusinessUnitCode.KARINDERYA,
            REALTIME_EVENTS.SALE_CREATED,
            { entityType: 'SALE', entityId: sale.id },
          );
        });

        return { saleId: sale.id, changeGiven: change };
      },
    );

    const reloaded = await this.saleRepo.findOneOrFail({
      where: { id: saleId },
      relations: ['businessUnit', 'operatingPeriod', 'items', 'payments', 'payments.paymentMethod'],
    });
    return this.enrichSale(reloaded, changeGiven);
  }

  async createSariSariSale(
    dto: CreateSariSariSaleDto,
    actor: AuthenticatedUser,
  ): Promise<SaleView> {
    const businessDate = dto.businessDate ?? getManilaBusinessDate();

    const { saleId, changeGiven } = await runInTransaction(
      this.dataSource,
      async ({ manager, afterCommit }) => {
        const sariSari = await manager
          .getRepository(BusinessUnitEntity)
          .findOneByOrFail({ code: BusinessUnitCode.SARI_SARI_STORE });

        const itemRepo = manager.getRepository(InventoryItemEntity);
        const movementRepo = manager.getRepository(InventoryMovementEntity);
        const saleItems: SaleItemEntity[] = [];
        const lineTotals: string[] = [];
        const deductions: Array<{ item: InventoryItemEntity; qty: Decimal }> = [];

        for (const reqItem of dto.items) {
          const item = await itemRepo
            .createQueryBuilder('item')
            .setLock('pessimistic_write')
            .where('item.id = :id AND item.businessUnitId = :buId AND item.isActive = true', {
              id: reqItem.inventoryItemId,
              buId: sariSari.id,
            })
            .getOne();

          if (!item) {
            throw new BadRequestException(
              `Sari-Sari product "${reqItem.inventoryItemId}" is not available.`,
            );
          }

          const unitPrice = toMoneyString(item.sellingPrice);
          const lineTotal = mulMoney(unitPrice, reqItem.quantity);
          lineTotals.push(lineTotal);

          const saleItem = new SaleItemEntity();
          saleItem.menuItemServingId = null;
          saleItem.inventoryItemId = item.id;
          saleItem.itemNameSnapshot = item.name;
          saleItem.servingNameSnapshot = null;
          saleItem.unitPriceSnapshot = unitPrice;
          saleItem.quantity = new Decimal(reqItem.quantity).toFixed(3);
          saleItem.lineTotal = lineTotal;
          saleItems.push(saleItem);

          deductions.push({ item, qty: toDecimal(reqItem.quantity) });
        }

        const totalAmount = sumMoney(lineTotals);
        const received = toMoneyString(dto.amountReceived);
        const appliedPayment = compareMoney(received, totalAmount) > 0 ? totalAmount : received;
        const change =
          compareMoney(received, totalAmount) > 0 ? subMoney(received, totalAmount) : '0.00';

        const paymentStatus = this.computePaymentStatus(totalAmount, appliedPayment);

        const sale = await manager.getRepository(SaleEntity).save(
          manager.getRepository(SaleEntity).create({
            businessUnitId: sariSari.id,
            operatingPeriodId: null,
            businessDate,
            customerReference: dto.customerReference?.trim() ?? null,
            totalAmount,
            paymentStatus,
            status: SaleRecordStatus.ACTIVE,
            notes: dto.notes?.trim() ?? null,
            recordedByUserId: actor.id,
            items: saleItems,
          }),
        );

        // Deduct product-level stock in inventory_movements
        for (const d of deductions) {
          await movementRepo.save(
            movementRepo.create({
              businessUnitId: sariSari.id,
              inventoryItemId: d.item.id,
              movementType: InventoryMovementType.SALE_DEDUCTION,
              quantityDeltaBase: d.qty.negated().toFixed(4),
              sourceType: 'SALE',
              sourceId: sale.id,
              createdByUserId: actor.id,
            }),
          );
        }

        if (compareMoney(appliedPayment, '0.00') > 0) {
          const method = await manager.getRepository(PaymentMethodEntity).findOne({
            where: { code: (dto.paymentMethodCode || 'CASH').toUpperCase(), isActive: true },
          });
          await manager.getRepository(PaymentEntity).save(
            manager.getRepository(PaymentEntity).create({
              saleId: sale.id,
              paymentMethodId: method?.id ?? null,
              amount: appliedPayment,
              status: PaymentRecordStatus.POSTED,
              recordedByUserId: actor.id,
            }),
          );
          await this.financeService.recordCashMovementInTx(manager, {
            allocationScope: AllocationScope.BUSINESS_UNIT,
            businessUnitId: sale.businessUnitId,
            direction: CashDirection.IN,
            category: CashTransactionCategory.SALE_COLLECTION,
            amount: appliedPayment,
            sourceType: 'SALE',
            sourceId: sale.id,
            notes: 'Sale collection',
            recordedByUserId: actor.id,
          });
        }

        await this.auditService.record(
          {
            entityType: 'SALE',
            entityId: sale.id,
            action: 'SARI_SARI_SALE_CREATED',
            actorUserId: actor.id,
            businessUnitId: sariSari.id,
            afterState: {
              totalAmount,
              amountPaid: appliedPayment,
              paymentStatus,
              itemCount: saleItems.length,
            },
          },
          manager,
        );

        afterCommit(() => {
          this.realtimeGateway.emitBusinessUnitEvent(
            BusinessUnitCode.SARI_SARI_STORE,
            REALTIME_EVENTS.SALE_CREATED,
            { entityType: 'SALE', entityId: sale.id },
          );
          this.realtimeGateway.emitBusinessUnitEvent(
            BusinessUnitCode.SARI_SARI_STORE,
            REALTIME_EVENTS.INVENTORY_UPDATED,
            { entityType: 'SALE', entityId: sale.id },
          );
        });

        return { saleId: sale.id, changeGiven: change };
      },
    );

    const reloaded = await this.saleRepo.findOneOrFail({
      where: { id: saleId },
      relations: ['businessUnit', 'operatingPeriod', 'items', 'payments', 'payments.paymentMethod'],
    });
    return this.enrichSale(reloaded, changeGiven);
  }

  /**
   * Sari-Sari Store Mode B: Daily Sales Summary.
   * Never deducts product-level stock; enforces double-counting safeguards.
   */
  async createSariSariDailySummary(
    dto: CreateDailySalesSummaryDto,
    actor: AuthenticatedUser,
  ): Promise<DailySalesSummaryEntity> {
    return runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const sariSari = await manager
        .getRepository(BusinessUnitEntity)
        .findOneByOrFail({ code: BusinessUnitCode.SARI_SARI_STORE });

      const summaryRepo = manager.getRepository(DailySalesSummaryEntity);

      // Safeguard 1: Prevent duplicate active summary for the same date
      const existingSummary = await summaryRepo.findOne({
        where: {
          businessUnitId: sariSari.id,
          businessDate: dto.businessDate,
          status: SummaryStatus.ACTIVE,
        },
      });
      if (existingSummary) {
        throw new ConflictException(
          `An active daily sales summary already exists for ${dto.businessDate}. Void it first to prevent double counting.`,
        );
      }

      // Safeguard 2: If SUMMARY_ONLY_DAY, block when itemized sales already exist on that date
      if (dto.reconciliationMode === SummaryReconciliationMode.SUMMARY_ONLY_DAY) {
        const itemizedCount = await manager.getRepository(SaleEntity).count({
          where: {
            businessUnitId: sariSari.id,
            businessDate: dto.businessDate,
            status: SaleRecordStatus.ACTIVE,
          },
        });
        if (itemizedCount > 0) {
          throw new ConflictException(
            `There are already ${itemizedCount} itemized Sari-Sari sale(s) on ${dto.businessDate}. Use ADDITIONAL_UNITEMIZED mode for extra unitemized sales to avoid double counting.`,
          );
        }
      }

      const saved = await summaryRepo.save(
        summaryRepo.create({
          businessUnitId: sariSari.id,
          businessDate: dto.businessDate,
          reconciliationMode: dto.reconciliationMode,
          totalSalesAmount: toMoneyString(dto.totalSalesAmount),
          totalCollectionsAmount: toMoneyString(dto.totalCollectionsAmount),
          status: SummaryStatus.ACTIVE,
          notes: dto.notes?.trim() ?? null,
          recordedByUserId: actor.id,
        }),
      );

      if (compareMoney(saved.totalCollectionsAmount, '0.00') > 0) {
        await this.financeService.recordCashMovementInTx(manager, {
          allocationScope: AllocationScope.BUSINESS_UNIT,
          businessUnitId: sariSari.id,
          direction: CashDirection.IN,
          category: CashTransactionCategory.SALE_COLLECTION,
          amount: saved.totalCollectionsAmount,
          sourceType: 'DAILY_SALES_SUMMARY',
          sourceId: saved.id,
          notes: `Sari-Sari daily summary collections (${saved.businessDate})`,
          recordedByUserId: actor.id,
        });
      }

      await this.auditService.record(
        {
          entityType: 'DAILY_SALES_SUMMARY',
          entityId: saved.id,
          action: 'DAILY_SUMMARY_CREATED',
          actorUserId: actor.id,
          businessUnitId: sariSari.id,
          afterState: {
            businessDate: saved.businessDate,
            reconciliationMode: saved.reconciliationMode,
            totalSalesAmount: saved.totalSalesAmount,
            totalCollectionsAmount: saved.totalCollectionsAmount,
          },
        },
        manager,
      );

      afterCommit(() => {
        this.realtimeGateway.emitBusinessUnitEvent(
          BusinessUnitCode.SARI_SARI_STORE,
          REALTIME_EVENTS.SALE_CREATED,
          { entityType: 'DAILY_SALES_SUMMARY', entityId: saved.id },
        );
      });

      return saved;
    });
  }

  async recordAdditionalPayment(
    saleId: string,
    dto: RecordPaymentDto,
    actor: AuthenticatedUser,
  ): Promise<SaleView> {
    await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const sale = await manager
        .getRepository(SaleEntity)
        .createQueryBuilder('sale')
        .setLock('pessimistic_write')
        .where('sale.id = :id', { id: saleId })
        .getOne();

      if (!sale) {
        throw new NotFoundException('Sale not found.');
      }
      if (sale.status === SaleRecordStatus.VOIDED) {
        throw new BadRequestException('Cannot record a payment against a voided sale.');
      }

      const existingPayments = await manager.getRepository(PaymentEntity).find({
        where: { saleId: sale.id, status: PaymentRecordStatus.POSTED },
      });
      const alreadyPaid = sumMoney(existingPayments.map((p) => p.amount));
      const outstanding = subMoney(sale.totalAmount, alreadyPaid);

      if (compareMoney(outstanding, '0.00') <= 0) {
        throw new BadRequestException('This sale is already fully paid.');
      }

      const paymentAmount = toMoneyString(dto.amount);
      if (compareMoney(paymentAmount, outstanding) > 0) {
        throw new BadRequestException(
          `Payment amount (₱${paymentAmount}) exceeds outstanding balance (₱${outstanding}).`,
        );
      }

      const method = await manager.getRepository(PaymentMethodEntity).findOne({
        where: { code: (dto.paymentMethodCode || 'CASH').toUpperCase(), isActive: true },
      });

      await manager.getRepository(PaymentEntity).save(
        manager.getRepository(PaymentEntity).create({
          saleId: sale.id,
          paymentMethodId: method?.id ?? null,
          amount: paymentAmount,
          status: PaymentRecordStatus.POSTED,
          notes: dto.notes?.trim() ?? null,
          recordedByUserId: actor.id,
        }),
      );
      await this.financeService.recordCashMovementInTx(manager, {
        allocationScope: AllocationScope.BUSINESS_UNIT,
        businessUnitId: sale.businessUnitId,
        direction: CashDirection.IN,
        category: CashTransactionCategory.SALE_COLLECTION,
        amount: paymentAmount,
        sourceType: 'PAYMENT',
        sourceId: sale.id,
        notes: 'Partial payment collection',
        recordedByUserId: actor.id,
      });

      const newTotalPaid = addMoney(alreadyPaid, paymentAmount);
      const newStatus = this.computePaymentStatus(sale.totalAmount, newTotalPaid);
      sale.paymentStatus = newStatus;
      await manager.getRepository(SaleEntity).save(sale);

      const bu = await manager
        .getRepository(BusinessUnitEntity)
        .findOneByOrFail({ id: sale.businessUnitId });

      await this.auditService.record(
        {
          entityType: 'SALE',
          entityId: sale.id,
          action: 'PAYMENT_RECORDED',
          actorUserId: actor.id,
          businessUnitId: sale.businessUnitId,
          afterState: {
            paymentAmount,
            totalPaid: newTotalPaid,
            outstandingBalance: subMoney(sale.totalAmount, newTotalPaid),
            paymentStatus: newStatus,
          },
        },
        manager,
      );

      afterCommit(() => {
        this.realtimeGateway.emitBusinessUnitEvent(
          bu.code as BusinessUnitCode,
          REALTIME_EVENTS.PAYMENT_RECORDED,
          { entityType: 'SALE', entityId: sale.id },
        );
      });
    });

    const reloaded = await this.saleRepo.findOneOrFail({
      where: { id: saleId },
      relations: ['businessUnit', 'operatingPeriod', 'items', 'payments', 'payments.paymentMethod'],
    });
    return this.enrichSale(reloaded);
  }

  async voidSale(saleId: string, dto: VoidSaleDto, actor: AuthenticatedUser): Promise<SaleView> {
    await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const sale = await manager.getRepository(SaleEntity).findOne({
        where: { id: saleId },
        relations: ['businessUnit', 'items', 'payments'],
      });
      if (!sale) {
        throw new NotFoundException('Sale not found.');
      }
      if (sale.status === SaleRecordStatus.VOIDED) {
        throw new BadRequestException('Sale is already voided.');
      }

      sale.status = SaleRecordStatus.VOIDED;
      sale.voidReason = dto.reason.trim();
      sale.voidedByUserId = actor.id;
      sale.voidedAt = new Date();
      await manager.getRepository(SaleEntity).save(sale);

      // Reverse posted payments
      for (const payment of sale.payments ?? []) {
        if (payment.status === PaymentRecordStatus.POSTED) {
          payment.status = PaymentRecordStatus.REVERSED;
          await manager.getRepository(PaymentEntity).save(payment);
        }
      }

      // Restore deducted product inventory for itemized Sari-Sari sales
      const movementRepo = manager.getRepository(InventoryMovementEntity);
      for (const item of sale.items ?? []) {
        if (item.inventoryItemId) {
          await movementRepo.save(
            movementRepo.create({
              businessUnitId: sale.businessUnitId,
              inventoryItemId: item.inventoryItemId,
              movementType: InventoryMovementType.VOID_REVERSAL,
              quantityDeltaBase: new Decimal(item.quantity).toFixed(4),
              sourceType: 'SALE_VOID',
              sourceId: sale.id,
              notes: `Void reversal: ${dto.reason.trim()}`,
              createdByUserId: actor.id,
            }),
          );
        }
      }

      await this.auditService.record(
        {
          entityType: 'SALE',
          entityId: sale.id,
          action: 'SALE_VOIDED',
          actorUserId: actor.id,
          businessUnitId: sale.businessUnitId,
          beforeState: { status: SaleRecordStatus.ACTIVE, totalAmount: sale.totalAmount },
          afterState: { status: SaleRecordStatus.VOIDED },
          reason: dto.reason.trim(),
        },
        manager,
      );

      afterCommit(() => {
        this.realtimeGateway.emitBusinessUnitEvent(
          sale.businessUnit.code as BusinessUnitCode,
          REALTIME_EVENTS.SALE_VOIDED,
          { entityType: 'SALE', entityId: sale.id },
        );
      });
    });

    const reloaded = await this.saleRepo.findOneOrFail({
      where: { id: saleId },
      relations: ['businessUnit', 'operatingPeriod', 'items', 'payments', 'payments.paymentMethod'],
    });
    return this.enrichSale(reloaded);
  }

  async listSales(options?: {
    businessUnitCode?: BusinessUnitCode;
    businessDate?: string;
    paymentStatus?: PaymentStatus;
  }): Promise<SaleView[]> {
    const qb = this.saleRepo
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.businessUnit', 'businessUnit')
      .leftJoinAndSelect('sale.operatingPeriod', 'operatingPeriod')
      .leftJoinAndSelect('sale.items', 'items')
      .leftJoinAndSelect('sale.payments', 'payments')
      .leftJoinAndSelect('payments.paymentMethod', 'paymentMethod')
      .orderBy('sale.soldAt', 'DESC')
      .take(100);

    if (options?.businessUnitCode) {
      qb.andWhere('businessUnit.code = :buCode', { buCode: options.businessUnitCode });
    }
    if (options?.businessDate) {
      qb.andWhere('sale.businessDate = :businessDate', { businessDate: options.businessDate });
    }
    if (options?.paymentStatus) {
      qb.andWhere('sale.paymentStatus = :paymentStatus', {
        paymentStatus: options.paymentStatus,
      });
    }

    const sales = await qb.getMany();
    return sales.map((s) => this.enrichSale(s));
  }

  async listDailySummaries(businessDate?: string): Promise<DailySalesSummaryEntity[]> {
    const qb = this.summaryRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.businessUnit', 'businessUnit')
      .orderBy('s.businessDate', 'DESC')
      .take(50);

    if (businessDate) {
      qb.andWhere('s.businessDate = :businessDate', { businessDate });
    }

    return qb.getMany();
  }

  /**
   * Separate business-unit sales vs collections report + consolidated totals.
   */
  async getSalesSummary(startDate?: string, endDate?: string) {
    const today = getManilaBusinessDate();
    const from = startDate || today;
    const to = endDate || today;

    const units = await this.buRepo.find({ order: { code: 'ASC' } });
    const activeSales = await this.saleRepo
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.businessUnit', 'businessUnit')
      .leftJoinAndSelect('sale.payments', 'payments')
      .where('sale.status = :status', { status: SaleRecordStatus.ACTIVE })
      .andWhere('sale.businessDate BETWEEN :from AND :to', { from, to })
      .getMany();

    const activeSummaries = await this.summaryRepo
      .createQueryBuilder('summary')
      .leftJoinAndSelect('summary.businessUnit', 'businessUnit')
      .where('summary.status = :status', { status: SummaryStatus.ACTIVE })
      .andWhere('summary.businessDate BETWEEN :from AND :to', { from, to })
      .getMany();

    const byBusinessUnit: BusinessUnitSalesReport[] = units.map((bu) => {
      const unitSales = activeSales.filter((s) => s.businessUnitId === bu.id);
      const unitSummaries = activeSummaries.filter((s) => s.businessUnitId === bu.id);

      const itemizedSalesRevenue = sumMoney(unitSales.map((s) => s.totalAmount));
      const dailySummarySalesRevenue = sumMoney(unitSummaries.map((s) => s.totalSalesAmount));
      const totalSalesRevenue = addMoney(itemizedSalesRevenue, dailySummarySalesRevenue);

      const itemizedCollections = sumMoney(
        unitSales.flatMap((s) =>
          (s.payments ?? [])
            .filter((p) => p.status === PaymentRecordStatus.POSTED)
            .map((p) => p.amount),
        ),
      );
      const summaryCollections = sumMoney(unitSummaries.map((s) => s.totalCollectionsAmount));
      const totalCollections = addMoney(itemizedCollections, summaryCollections);
      const totalOutstandingBalance = subMoney(totalSalesRevenue, totalCollections);

      return {
        businessUnitCode: bu.code,
        itemizedSalesRevenue,
        dailySummarySalesRevenue,
        totalSalesRevenue,
        totalCollections,
        totalOutstandingBalance,
        saleCount: unitSales.length,
        dailySummaryCount: unitSummaries.length,
      };
    });

    const consolidated = {
      totalSalesRevenue: sumMoney(byBusinessUnit.map((b) => b.totalSalesRevenue)),
      totalCollections: sumMoney(byBusinessUnit.map((b) => b.totalCollections)),
      totalOutstandingBalance: sumMoney(byBusinessUnit.map((b) => b.totalOutstandingBalance)),
    };

    return {
      startDate: from,
      endDate: to,
      byBusinessUnit,
      consolidated,
    };
  }
}
