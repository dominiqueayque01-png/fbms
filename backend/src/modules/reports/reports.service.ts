import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { Repository } from 'typeorm';
import { AllocationScope, BusinessUnitCode } from '../../common/constants/domain.constants';
import { addMoney, subMoney, sumMoney } from '../../common/decimal/money.util';
import { getManilaBusinessDate } from '../../common/time/manila-time.util';
import { BillEntity } from '../finance/entities/bill.entity';
import {
  CashDirection,
  CashTransactionEntity,
  CashTransactionStatus,
} from '../finance/entities/cash-transaction.entity';
import { DailyCashClosingEntity } from '../finance/entities/daily-cash-closing.entity';
import { ExpenseEntity, ExpenseRecordStatus } from '../finance/entities/expense.entity';
import { FinanceService } from '../finance/finance.service';
import { InternalConsumptionEntity } from '../internal-consumption/entities/internal-consumption.entity';
import { InventoryService } from '../inventory/inventory.service';
import { ProductionService } from '../production/production.service';
import { PurchaseEntity, PurchaseRecordStatus } from '../purchases/entities/purchase.entity';
import {
  DailySalesSummaryEntity,
  SummaryStatus,
} from '../sales/entities/daily-sales-summary.entity';
import { PaymentRecordStatus } from '../sales/entities/payment.entity';
import { PaymentStatus, SaleEntity, SaleRecordStatus } from '../sales/entities/sale.entity';
import { SalesService } from '../sales/sales.service';

@Injectable()
export class ReportsService {
  constructor(
    private readonly salesService: SalesService,
    private readonly inventoryService: InventoryService,
    private readonly productionService: ProductionService,
    private readonly financeService: FinanceService,
    @InjectRepository(SaleEntity)
    private readonly saleRepo: Repository<SaleEntity>,
    @InjectRepository(DailySalesSummaryEntity)
    private readonly summaryRepo: Repository<DailySalesSummaryEntity>,
    @InjectRepository(PurchaseEntity)
    private readonly purchaseRepo: Repository<PurchaseEntity>,
    @InjectRepository(ExpenseEntity)
    private readonly expenseRepo: Repository<ExpenseEntity>,
    @InjectRepository(BillEntity)
    private readonly billRepo: Repository<BillEntity>,
    @InjectRepository(CashTransactionEntity)
    private readonly cashTxRepo: Repository<CashTransactionEntity>,
    @InjectRepository(DailyCashClosingEntity)
    private readonly closingRepo: Repository<DailyCashClosingEntity>,
    @InjectRepository(InternalConsumptionEntity)
    private readonly internalRepo: Repository<InternalConsumptionEntity>,
  ) {}

  async getDashboardOverview(startDate?: string, endDate?: string) {
    const today = getManilaBusinessDate();
    const from = startDate || today;
    const to = endDate || today;

    const [
      salesSummary,
      karinderyaByPeriod,
      purchases,
      expenses,
      sharedCash,
      lowStockItems,
      productionSummary,
      partialPayments,
    ] = await Promise.all([
      this.salesService.getSalesSummary(from, to),
      this.getKarinderyaSalesByPeriod(from, to),
      this.purchaseRepo
        .createQueryBuilder('p')
        .leftJoinAndSelect('p.businessUnit', 'bu')
        .where('p.status = :status', { status: PurchaseRecordStatus.ACTIVE })
        .andWhere('p.purchaseDate BETWEEN :from AND :to', { from, to })
        .getMany(),
      this.expenseRepo
        .createQueryBuilder('e')
        .leftJoinAndSelect('e.businessUnit', 'bu')
        .where('e.status = :status', { status: ExpenseRecordStatus.ACTIVE })
        .andWhere('e.expenseDate BETWEEN :from AND :to', { from, to })
        .getMany(),
      this.financeService.getSharedCashSummary(),
      this.inventoryService.getStockOverview({ lowStockOnly: true }),
      this.getProductionSummary(from, to),
      this.getPartialPaymentsReport(),
    ]);

    const sumPurchasesFor = (scope: 'KARINDERYA' | 'SARI_SARI_STORE' | 'SHARED') =>
      sumMoney(
        purchases
          .filter((p) =>
            scope === 'SHARED'
              ? p.allocationScope === AllocationScope.SHARED
              : p.businessUnit?.code === scope,
          )
          .map((p) => p.totalAmount),
      );

    const sumExpensesFor = (scope: 'KARINDERYA' | 'SARI_SARI_STORE' | 'SHARED') =>
      sumMoney(
        expenses
          .filter((e) =>
            scope === 'SHARED'
              ? e.allocationScope === AllocationScope.SHARED
              : e.businessUnit?.code === scope,
          )
          .map((e) => e.amount),
      );

    const sariReport = salesSummary.byBusinessUnit.find(
      (b) => b.businessUnitCode === BusinessUnitCode.SARI_SARI_STORE,
    );

    return {
      startDate: from,
      endDate: to,
      sales: salesSummary,
      karinderyaByPeriod,
      sariSariProductDetailAvailable: (sariReport?.dailySummaryCount ?? 0) === 0,
      sariSariDataNote:
        (sariReport?.dailySummaryCount ?? 0) > 0
          ? 'One or more days include Sari-Sari daily summary totals; product-level quantities and exact product profitability are unavailable for summary-only sales.'
          : null,
      purchasesByScope: {
        KARINDERYA: sumPurchasesFor('KARINDERYA'),
        SARI_SARI_STORE: sumPurchasesFor('SARI_SARI_STORE'),
        SHARED: sumPurchasesFor('SHARED'),
        TOTAL: sumMoney(purchases.map((p) => p.totalAmount)),
      },
      expensesByScope: {
        KARINDERYA: sumExpensesFor('KARINDERYA'),
        SARI_SARI_STORE: sumExpensesFor('SARI_SARI_STORE'),
        SHARED: sumExpensesFor('SHARED'),
        TOTAL: sumMoney(expenses.map((e) => e.amount)),
      },
      sharedCash: {
        physicalCashBalance: sharedCash.physicalCashBalance,
        earmarkedInPool: sharedCash.earmarkedInPool,
        unallocatedWorkingCash: sharedCash.unallocatedWorkingCash,
        carriedForwardOpeningCapital: sharedCash.carriedForwardOpeningCapital,
        latestClosingDate: sharedCash.latestClosingDate,
      },
      partialPayments: {
        openSaleCount: partialPayments.length,
        totalOutstandingBalance: sumMoney(partialPayments.map((p) => p.outstandingBalance)),
      },
      lowStock: {
        count: lowStockItems.length,
        items: lowStockItems.slice(0, 10).map((i) => ({
          id: i.id,
          name: i.name,
          businessUnitCode: i.businessUnit?.code,
          currentStockBase: i.currentStockBase,
          reorderLevel: i.reorderLevel,
          unitCode: i.baseUnit.code,
        })),
      },
      production: productionSummary.totals,
    };
  }

  async getKarinderyaSalesByPeriod(startDate: string, endDate: string) {
    const sales = await this.saleRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.businessUnit', 'bu')
      .leftJoinAndSelect('s.operatingPeriod', 'period')
      .leftJoinAndSelect('s.payments', 'payments')
      .where('bu.code = :code', { code: BusinessUnitCode.KARINDERYA })
      .andWhere('s.status = :status', { status: SaleRecordStatus.ACTIVE })
      .andWhere('s.businessDate BETWEEN :startDate AND :endDate', { startDate, endDate })
      .getMany();

    const buckets = new Map<
      string,
      {
        periodCode: string;
        periodName: string;
        salesRevenue: string;
        collections: string;
        count: number;
      }
    >();

    for (const s of sales) {
      const key = s.operatingPeriod?.code ?? 'UNSPECIFIED';
      const name = s.operatingPeriod?.name ?? 'Unspecified Period';
      const existing = buckets.get(key) ?? {
        periodCode: key,
        periodName: name,
        salesRevenue: '0.00',
        collections: '0.00',
        count: 0,
      };
      const paid = sumMoney(
        (s.payments ?? [])
          .filter((p) => p.status === PaymentRecordStatus.POSTED)
          .map((p) => p.amount),
      );
      existing.salesRevenue = addMoney(existing.salesRevenue, s.totalAmount);
      existing.collections = addMoney(existing.collections, paid);
      existing.count += 1;
      buckets.set(key, existing);
    }

    return Array.from(buckets.values());
  }

  async getSalesByItem(startDate?: string, endDate?: string, businessUnitCode?: BusinessUnitCode) {
    const today = getManilaBusinessDate();
    const from = startDate || today;
    const to = endDate || today;

    const qb = this.saleRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.businessUnit', 'bu')
      .leftJoinAndSelect('s.items', 'items')
      .where('s.status = :status', { status: SaleRecordStatus.ACTIVE })
      .andWhere('s.businessDate BETWEEN :from AND :to', { from, to });

    if (businessUnitCode) {
      qb.andWhere('bu.code = :buCode', { buCode: businessUnitCode });
    }

    const sales = await qb.getMany();
    const grouped = new Map<
      string,
      {
        businessUnitCode: string;
        itemName: string;
        servingName: string | null;
        totalQuantity: Decimal;
        totalRevenue: string;
      }
    >();

    for (const s of sales) {
      for (const it of s.items ?? []) {
        const key = `${s.businessUnit.code}::${it.itemNameSnapshot}::${it.servingNameSnapshot ?? ''}`;
        const row = grouped.get(key) ?? {
          businessUnitCode: s.businessUnit.code,
          itemName: it.itemNameSnapshot,
          servingName: it.servingNameSnapshot,
          totalQuantity: new Decimal(0),
          totalRevenue: '0.00',
        };
        row.totalQuantity = row.totalQuantity.plus(new Decimal(it.quantity));
        row.totalRevenue = addMoney(row.totalRevenue, it.lineTotal);
        grouped.set(key, row);
      }
    }

    const summaryCount = await this.summaryRepo
      .createQueryBuilder('sum')
      .where('sum.status = :status', { status: SummaryStatus.ACTIVE })
      .andWhere('sum.businessDate BETWEEN :from AND :to', { from, to })
      .getCount();

    return {
      startDate: from,
      endDate: to,
      includesSariSariSummaries: summaryCount > 0,
      note:
        summaryCount > 0
          ? 'Daily summary Sari-Sari sales are excluded from item-level counts because individual products were not recorded.'
          : null,
      items: Array.from(grouped.values())
        .map((r) => ({
          businessUnitCode: r.businessUnitCode,
          itemName: r.itemName,
          servingName: r.servingName,
          totalQuantity: r.totalQuantity.toFixed(3),
          totalRevenue: r.totalRevenue,
        }))
        .sort((a, b) => Number(b.totalRevenue) - Number(a.totalRevenue)),
    };
  }

  async getPartialPaymentsReport() {
    const sales = await this.saleRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.businessUnit', 'bu')
      .leftJoinAndSelect('s.payments', 'payments')
      .where('s.status = :status', { status: SaleRecordStatus.ACTIVE })
      .andWhere('s.paymentStatus IN (:...statuses)', {
        statuses: [PaymentStatus.UNPAID, PaymentStatus.PARTIALLY_PAID],
      })
      .orderBy('s.soldAt', 'DESC')
      .getMany();

    return sales.map((s) => {
      const totalPaid = sumMoney(
        (s.payments ?? [])
          .filter((p) => p.status === PaymentRecordStatus.POSTED)
          .map((p) => p.amount),
      );
      return {
        saleId: s.id,
        businessUnitCode: s.businessUnit.code,
        businessDate: s.businessDate,
        customerReference: s.customerReference,
        totalAmount: s.totalAmount,
        totalPaid,
        outstandingBalance: subMoney(s.totalAmount, totalPaid),
        paymentStatus: s.paymentStatus,
        soldAt: s.soldAt,
      };
    });
  }

  async getProductionSummary(startDate?: string, endDate?: string) {
    const today = getManilaBusinessDate();
    const from = startDate || today;
    const to = endDate || today;

    const allBatches = await this.productionService.listBatches();
    const batches = allBatches.filter((b) => b.businessDate >= from && b.businessDate <= to);

    const sumField = (getter: (b: (typeof batches)[number]) => string) =>
      batches.reduce((acc, b) => acc.plus(new Decimal(getter(b))), new Decimal(0)).toFixed(3);

    return {
      startDate: from,
      endDate: to,
      totals: {
        batchCount: batches.length,
        totalProduced: sumField((b) => b.quantityProduced),
        totalSold: sumField((b) => b.soldQuantity),
        totalFamilyConsumption: sumField((b) => b.familyConsumptionQuantity),
        totalSpoiled: sumField((b) => b.spoiledQuantity),
        totalRemaining: sumField((b) => b.remainingQuantity),
      },
      batches,
    };
  }

  async getFinancialPerformance(startDate?: string, endDate?: string) {
    const today = getManilaBusinessDate();
    const from = startDate || today;
    const to = endDate || today;

    const [salesSummary, expenses, bills, purchases, closings, cashTxs, internalConsumptions] =
      await Promise.all([
        this.salesService.getSalesSummary(from, to),
        this.expenseRepo
          .createQueryBuilder('e')
          .leftJoinAndSelect('e.businessUnit', 'bu')
          .where('e.status = :status', { status: ExpenseRecordStatus.ACTIVE })
          .andWhere('e.expenseDate BETWEEN :from AND :to', { from, to })
          .getMany(),
        this.billRepo.find({ relations: ['businessUnit'] }),
        this.purchaseRepo
          .createQueryBuilder('p')
          .leftJoinAndSelect('p.businessUnit', 'bu')
          .where('p.status = :status', { status: PurchaseRecordStatus.ACTIVE })
          .andWhere('p.purchaseDate BETWEEN :from AND :to', { from, to })
          .getMany(),
        this.closingRepo
          .createQueryBuilder('c')
          .where('c.closingDate BETWEEN :from AND :to', { from, to })
          .orderBy('c.closingDate', 'DESC')
          .getMany(),
        this.cashTxRepo.find({
          where: { status: CashTransactionStatus.POSTED },
          relations: ['businessUnit'],
        }),
        this.internalRepo
          .createQueryBuilder('ic')
          .where('ic.consumptionDate BETWEEN :from AND :to', { from, to })
          .getMany(),
      ]);

    const buildUnitPerformance = (code: BusinessUnitCode) => {
      const salesRow = salesSummary.byBusinessUnit.find((b) => b.businessUnitCode === code);
      const unitExpenses = expenses.filter((e) => e.businessUnit?.code === code);
      const unitPurchases = purchases.filter((p) => p.businessUnit?.code === code);

      return {
        businessUnitCode: code,
        salesRevenue: salesRow?.totalSalesRevenue ?? '0.00',
        cashCollections: salesRow?.totalCollections ?? '0.00',
        outstandingReceivables: salesRow?.totalOutstandingBalance ?? '0.00',
        inventoryPurchasesRecorded: sumMoney(unitPurchases.map((p) => p.totalAmount)),
        operatingExpenses: sumMoney(unitExpenses.map((e) => e.amount)),
        cogsStatus: 'ESTIMATED_OR_UNAVAILABLE',
        exactProfitStatus: 'UNAVAILABLE_UNTIL_RECIPES_AND_ITEMIZED_COGS_CONFIGURED',
        accountingNote:
          'Purchases are tracked as inventory additions, not immediate COGS. Exact gross/operating profit requires configured recipes and itemized product costs.',
      };
    };

    const sharedExpenses = sumMoney(
      expenses.filter((e) => e.allocationScope === AllocationScope.SHARED).map((e) => e.amount),
    );
    const totalCashIn = sumMoney(
      cashTxs.filter((t) => t.direction === CashDirection.IN).map((t) => t.amount),
    );
    const totalCashOut = sumMoney(
      cashTxs.filter((t) => t.direction === CashDirection.OUT).map((t) => t.amount),
    );

    return {
      startDate: from,
      endDate: to,
      reportBasisDisclaimer:
        'Sales revenue is accrual/invoice-based; cash pool balance is cash-based. Sales minus cash expenses is NOT labeled as profit. Internal transfers are excluded from consolidated revenue and external purchases.',
      byBusinessUnit: [
        buildUnitPerformance(BusinessUnitCode.KARINDERYA),
        buildUnitPerformance(BusinessUnitCode.SARI_SARI_STORE),
      ],
      sharedUnallocated: {
        sharedExpenses,
        sharedPurchases: sumMoney(
          purchases
            .filter((p) => p.allocationScope === AllocationScope.SHARED)
            .map((p) => p.totalAmount),
        ),
        unpaidBillsCount: bills.filter((b) => b.status === 'UNPAID').length,
        unpaidBillsTotal: sumMoney(bills.filter((b) => b.status === 'UNPAID').map((b) => b.amount)),
      },
      internalConsumptionSummary: {
        count: internalConsumptions.length,
        totalCostBasis: sumMoney(internalConsumptions.map((ic) => ic.totalCost)),
        note: 'Internal consumption and transfers do not inflate consolidated revenue or purchases.',
      },
      consolidated: {
        totalSalesRevenue: salesSummary.consolidated.totalSalesRevenue,
        totalCollections: salesSummary.consolidated.totalCollections,
        totalOutstandingBalance: salesSummary.consolidated.totalOutstandingBalance,
        totalOperatingExpenses: sumMoney(expenses.map((e) => e.amount)),
        totalInventoryPurchases: sumMoney(purchases.map((p) => p.totalAmount)),
        sharedCashPoolInflows: totalCashIn,
        sharedCashPoolOutflows: totalCashOut,
        sharedCashPoolBalance: subMoney(totalCashIn, totalCashOut),
        totalSavingsEarmarkedInPeriod: sumMoney(closings.map((c) => c.savingsAllocated)),
      },
      closingsHistory: closings,
    };
  }
}
