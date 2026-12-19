import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import {
  AllocationScope,
  REALTIME_EVENTS,
  SHARED_CASH_POOL_CODE,
} from '../../common/constants/domain.constants';
import {
  addMoney,
  compareMoney,
  subMoney,
  sumMoney,
  toMoneyString,
} from '../../common/decimal/money.util';
import { getManilaBusinessDate } from '../../common/time/manila-time.util';
import { runInTransaction } from '../../common/transactions/transaction-runner';
import { AuditService } from '../audit/audit.service';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { CashAccountEntity } from '../cash/entities/cash-account.entity';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { PaymentMethodEntity } from '../sales/entities/payment-method.entity';
import {
  CompleteDailyClosingDto,
  CreateBillDto,
  CreateExpenseDto,
  SetOpeningBalanceDto,
} from './dto/finance.dto';
import { BillEntity, BillStatus } from './entities/bill.entity';
import {
  CashDirection,
  CashTransactionCategory,
  CashTransactionEntity,
  CashTransactionStatus,
} from './entities/cash-transaction.entity';
import { DailyCashClosingEntity } from './entities/daily-cash-closing.entity';
import { FundAllocationEntity, FundType } from './entities/fund-allocation.entity';
import {
  ExpenseEntity,
  ExpensePaymentStatus,
  ExpenseRecordStatus,
} from './entities/expense.entity';

@Injectable()
export class FinanceService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ExpenseEntity)
    private readonly expenseRepo: Repository<ExpenseEntity>,
    @InjectRepository(BillEntity)
    private readonly billRepo: Repository<BillEntity>,
    @InjectRepository(CashAccountEntity)
    private readonly cashAccountRepo: Repository<CashAccountEntity>,
    @InjectRepository(CashTransactionEntity)
    private readonly cashTxRepo: Repository<CashTransactionEntity>,
    @InjectRepository(DailyCashClosingEntity)
    private readonly closingRepo: Repository<DailyCashClosingEntity>,
    private readonly auditService: AuditService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  async recordCashMovementInTx(
    manager: EntityManager,
    input: {
      allocationScope: AllocationScope;
      businessUnitId: string | null;
      direction: CashDirection;
      category: CashTransactionCategory;
      amount: string;
      sourceType?: string;
      sourceId?: string;
      notes?: string;
      recordedByUserId: string;
    },
  ): Promise<CashTransactionEntity> {
    const pool = await manager
      .getRepository(CashAccountEntity)
      .findOneByOrFail({ code: SHARED_CASH_POOL_CODE });

    return manager.getRepository(CashTransactionEntity).save(
      manager.getRepository(CashTransactionEntity).create({
        cashAccountId: pool.id,
        allocationScope: input.allocationScope,
        businessUnitId: input.businessUnitId,
        direction: input.direction,
        category: input.category,
        amount: toMoneyString(input.amount),
        sourceType: input.sourceType ?? null,
        sourceId: input.sourceId ?? null,
        status: CashTransactionStatus.POSTED,
        notes: input.notes ?? null,
        recordedByUserId: input.recordedByUserId,
      }),
    );
  }

  private async computePhysicalCashBalance(manager?: EntityManager): Promise<string> {
    const repo = manager ? manager.getRepository(CashTransactionEntity) : this.cashTxRepo;
    const pool = await (
      manager ? manager.getRepository(CashAccountEntity) : this.cashAccountRepo
    ).findOneByOrFail({ code: SHARED_CASH_POOL_CODE });

    const txs = await repo.find({
      where: { cashAccountId: pool.id, status: CashTransactionStatus.POSTED },
    });

    const totalIn = sumMoney(
      txs.filter((t) => t.direction === CashDirection.IN).map((t) => t.amount),
    );
    const totalOut = sumMoney(
      txs.filter((t) => t.direction === CashDirection.OUT).map((t) => t.amount),
    );
    return subMoney(totalIn, totalOut);
  }

  async setOpeningBalance(dto: SetOpeningBalanceDto, actor: AuthenticatedUser) {
    return runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const tx = await this.recordCashMovementInTx(manager, {
        allocationScope: AllocationScope.SHARED,
        businessUnitId: null,
        direction: CashDirection.IN,
        category: CashTransactionCategory.OPENING_BALANCE,
        amount: toMoneyString(dto.amount),
        sourceType: 'OPENING_BALANCE',
        notes: dto.notes?.trim() || 'Opening shared cash pool balance',
        recordedByUserId: actor.id,
      });

      await this.auditService.record(
        {
          entityType: 'CASH_TRANSACTION',
          entityId: tx.id,
          action: 'OPENING_BALANCE_RECORDED',
          actorUserId: actor.id,
          afterState: { amount: tx.amount },
        },
        manager,
      );

      afterCommit(() => {
        this.realtimeGateway.emitSharedFinanceEvent(REALTIME_EVENTS.CASH_CLOSING_COMPLETED, {
          entityType: 'CASH_TRANSACTION',
          entityId: tx.id,
        });
      });

      return tx;
    });
  }

  async createExpense(dto: CreateExpenseDto, actor: AuthenticatedUser): Promise<ExpenseEntity> {
    if (dto.allocationScope === AllocationScope.BUSINESS_UNIT && !dto.businessUnitCode) {
      throw new BadRequestException('businessUnitCode is required for BUSINESS_UNIT expenses.');
    }
    if (dto.allocationScope === AllocationScope.SHARED && dto.businessUnitCode) {
      throw new BadRequestException('businessUnitCode must be omitted for SHARED expenses.');
    }

    const expenseDate = dto.expenseDate ?? getManilaBusinessDate();
    const paymentStatus = dto.paymentStatus ?? ExpensePaymentStatus.PAID;

    const expenseId = await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      let businessUnit: BusinessUnitEntity | null = null;
      if (dto.businessUnitCode) {
        businessUnit = await manager
          .getRepository(BusinessUnitEntity)
          .findOneByOrFail({ code: dto.businessUnitCode });
      }

      const method = await manager.getRepository(PaymentMethodEntity).findOne({
        where: { code: (dto.paymentMethodCode || 'CASH').toUpperCase(), isActive: true },
      });

      const saved = await manager.getRepository(ExpenseEntity).save(
        manager.getRepository(ExpenseEntity).create({
          allocationScope: dto.allocationScope,
          businessUnitId: businessUnit?.id ?? null,
          expenseDate,
          category: dto.category.trim(),
          description: dto.description.trim(),
          amount: toMoneyString(dto.amount),
          paymentStatus,
          paymentDate: paymentStatus === ExpensePaymentStatus.PAID ? expenseDate : null,
          paymentMethodId: method?.id ?? null,
          notes: dto.notes?.trim() ?? null,
          status: ExpenseRecordStatus.ACTIVE,
          recordedByUserId: actor.id,
        }),
      );

      if (paymentStatus === ExpensePaymentStatus.PAID) {
        await this.recordCashMovementInTx(manager, {
          allocationScope: dto.allocationScope,
          businessUnitId: businessUnit?.id ?? null,
          direction: CashDirection.OUT,
          category: CashTransactionCategory.EXPENSE_PAYMENT,
          amount: saved.amount,
          sourceType: 'EXPENSE',
          sourceId: saved.id,
          notes: `${saved.category}: ${saved.description}`,
          recordedByUserId: actor.id,
        });
      }

      await this.auditService.record(
        {
          entityType: 'EXPENSE',
          entityId: saved.id,
          action: 'EXPENSE_RECORDED',
          actorUserId: actor.id,
          businessUnitId: businessUnit?.id ?? null,
          afterState: {
            category: saved.category,
            amount: saved.amount,
            paymentStatus: saved.paymentStatus,
          },
        },
        manager,
      );

      afterCommit(() => {
        this.realtimeGateway.emitSharedFinanceEvent(REALTIME_EVENTS.EXPENSE_RECORDED, {
          entityType: 'EXPENSE',
          entityId: saved.id,
        });
      });

      return saved.id;
    });

    return this.expenseRepo.findOneOrFail({
      where: { id: expenseId },
      relations: ['businessUnit', 'paymentMethod'],
    });
  }

  listExpenses(startDate?: string, endDate?: string): Promise<ExpenseEntity[]> {
    const qb = this.expenseRepo
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.businessUnit', 'bu')
      .leftJoinAndSelect('e.paymentMethod', 'pm')
      .orderBy('e.expenseDate', 'DESC')
      .addOrderBy('e.createdAt', 'DESC')
      .take(100);
    if (startDate) qb.andWhere('e.expenseDate >= :startDate', { startDate });
    if (endDate) qb.andWhere('e.expenseDate <= :endDate', { endDate });
    return qb.getMany();
  }

  async createBill(dto: CreateBillDto, actor: AuthenticatedUser): Promise<BillEntity> {
    if (dto.allocationScope === AllocationScope.BUSINESS_UNIT && !dto.businessUnitCode) {
      throw new BadRequestException('businessUnitCode is required for BUSINESS_UNIT bills.');
    }
    if (dto.allocationScope === AllocationScope.SHARED && dto.businessUnitCode) {
      throw new BadRequestException('businessUnitCode must be omitted for SHARED bills.');
    }

    let businessUnitId: string | null = null;
    if (dto.businessUnitCode) {
      const bu = await this.dataSource
        .getRepository(BusinessUnitEntity)
        .findOneByOrFail({ code: dto.businessUnitCode });
      businessUnitId = bu.id;
    }

    const bill = await this.billRepo.save(
      this.billRepo.create({
        allocationScope: dto.allocationScope,
        businessUnitId,
        billName: dto.billName.trim(),
        amount: toMoneyString(dto.amount),
        dueDate: dto.dueDate ?? null,
        status: BillStatus.UNPAID,
        notes: dto.notes?.trim() ?? null,
        recordedByUserId: actor.id,
      }),
    );

    return this.billRepo.findOneOrFail({ where: { id: bill.id }, relations: ['businessUnit'] });
  }

  listBills(): Promise<BillEntity[]> {
    return this.billRepo.find({
      relations: ['businessUnit'],
      order: { status: 'ASC', dueDate: 'ASC', createdAt: 'DESC' },
    });
  }

  async payBill(billId: string, actor: AuthenticatedUser): Promise<BillEntity> {
    await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const bill = await manager.getRepository(BillEntity).findOne({ where: { id: billId } });
      if (!bill) throw new NotFoundException('Bill not found.');
      if (bill.status === BillStatus.PAID) {
        throw new BadRequestException('Bill is already paid.');
      }

      bill.status = BillStatus.PAID;
      bill.paymentDate = getManilaBusinessDate();
      await manager.getRepository(BillEntity).save(bill);

      await this.recordCashMovementInTx(manager, {
        allocationScope: bill.allocationScope,
        businessUnitId: bill.businessUnitId,
        direction: CashDirection.OUT,
        category: CashTransactionCategory.BILL_PAYMENT,
        amount: bill.amount,
        sourceType: 'BILL',
        sourceId: bill.id,
        notes: `Bill paid: ${bill.billName}`,
        recordedByUserId: actor.id,
      });

      await this.auditService.record(
        {
          entityType: 'BILL',
          entityId: bill.id,
          action: 'BILL_PAID',
          actorUserId: actor.id,
          businessUnitId: bill.businessUnitId,
          afterState: { billName: bill.billName, amount: bill.amount },
        },
        manager,
      );

      afterCommit(() => {
        this.realtimeGateway.emitSharedFinanceEvent(REALTIME_EVENTS.EXPENSE_RECORDED, {
          entityType: 'BILL',
          entityId: bill.id,
        });
      });
    });

    return this.billRepo.findOneOrFail({ where: { id: billId }, relations: ['businessUnit'] });
  }

  async getSharedCashSummary() {
    const physicalCashBalance = await this.computePhysicalCashBalance();
    const latestClosing = await this.closingRepo.findOne({
      where: {},
      order: { closingDate: 'DESC' },
      relations: ['allocations'],
    });

    const inPoolSavings = latestClosing ? latestClosing.savingsAllocated : '0.00';
    const inPoolGrocery = latestClosing ? latestClosing.groceryAllocated : '0.00';
    const inPoolBills = latestClosing ? latestClosing.billsAllocated : '0.00';
    const totalEarmarkedInPool = sumMoney([inPoolSavings, inPoolGrocery, inPoolBills]);
    const unallocatedWorkingCash = subMoney(physicalCashBalance, totalEarmarkedInPool);

    const recentTransactions = await this.cashTxRepo.find({
      relations: ['businessUnit'],
      order: { occurredAt: 'DESC' },
      take: 30,
    });

    return {
      physicalCashBalance,
      earmarkedInPool: {
        savings: inPoolSavings,
        grocery: inPoolGrocery,
        bills: inPoolBills,
        total: totalEarmarkedInPool,
      },
      unallocatedWorkingCash,
      latestClosingDate: latestClosing?.closingDate ?? null,
      carriedForwardOpeningCapital: latestClosing?.closingWorkingCapital ?? physicalCashBalance,
      recentTransactions,
    };
  }

  async completeDailyClosing(
    dto: CompleteDailyClosingDto,
    actor: AuthenticatedUser,
  ): Promise<DailyCashClosingEntity> {
    const closingDate = dto.closingDate ?? getManilaBusinessDate();

    const closingId = await runInTransaction(this.dataSource, async ({ manager, afterCommit }) => {
      const pool = await manager
        .getRepository(CashAccountEntity)
        .findOneByOrFail({ code: SHARED_CASH_POOL_CODE });

      const existing = await manager
        .getRepository(DailyCashClosingEntity)
        .findOne({ where: { closingDate } });
      if (existing) {
        throw new ConflictException(`Daily cash closing for ${closingDate} is already recorded.`);
      }

      const previousClosing = await manager
        .getRepository(DailyCashClosingEntity)
        .createQueryBuilder('c')
        .where('c.closingDate < :closingDate', { closingDate })
        .orderBy('c.closingDate', 'DESC')
        .getOne();

      const expectedCashBalance = await this.computePhysicalCashBalance(manager);
      const openingWorkingCapital = previousClosing
        ? previousClosing.closingWorkingCapital
        : expectedCashBalance;

      const counted = toMoneyString(dto.countedCashBalance);
      const discrepancy = subMoney(counted, expectedCashBalance);

      const savings = toMoneyString(dto.savingsAllocated);
      const grocery = toMoneyString(dto.groceryAllocated);
      const bills = toMoneyString(dto.billsAllocated);
      const totalAllocated = sumMoney([savings, grocery, bills]);

      if (compareMoney(totalAllocated, counted) > 0) {
        throw new BadRequestException(
          `Total allocations (₱${totalAllocated}) cannot exceed counted cash balance (₱${counted}).`,
        );
      }

      const closingWorkingCapital = subMoney(counted, totalAllocated);

      // In-pool earmarks do NOT create cash_transactions outflows (Plan #20)
      const allocations: FundAllocationEntity[] = [
        { fundType: FundType.SAVINGS, amount: savings },
        { fundType: FundType.GROCERY, amount: grocery },
        { fundType: FundType.BILLS, amount: bills },
        { fundType: FundType.WORKING_CAPITAL, amount: closingWorkingCapital },
      ].map((a) => {
        const entity = new FundAllocationEntity();
        entity.fundType = a.fundType;
        entity.amount = a.amount;
        entity.isPhysicalOutflow = false;
        return entity;
      });

      const saved = await manager.getRepository(DailyCashClosingEntity).save(
        manager.getRepository(DailyCashClosingEntity).create({
          cashAccountId: pool.id,
          closingDate,
          openingWorkingCapital,
          expectedCashBalance,
          countedCashBalance: counted,
          discrepancyAmount: discrepancy,
          discrepancyExplanation: dto.discrepancyExplanation?.trim() ?? null,
          savingsAllocated: savings,
          groceryAllocated: grocery,
          billsAllocated: bills,
          closingWorkingCapital,
          closedByUserId: actor.id,
          allocations,
        }),
      );

      await this.auditService.record(
        {
          entityType: 'DAILY_CASH_CLOSING',
          entityId: saved.id,
          action: 'DAILY_CASH_CLOSING_COMPLETED',
          actorUserId: actor.id,
          afterState: {
            closingDate,
            expectedCashBalance,
            countedCashBalance: counted,
            discrepancyAmount: discrepancy,
            savingsAllocated: savings,
            groceryAllocated: grocery,
            billsAllocated: bills,
            closingWorkingCapital,
          },
        },
        manager,
      );

      afterCommit(() => {
        this.realtimeGateway.emitSharedFinanceEvent(REALTIME_EVENTS.CASH_CLOSING_COMPLETED, {
          entityType: 'DAILY_CASH_CLOSING',
          entityId: saved.id,
        });
      });

      return saved.id;
    });

    return this.closingRepo.findOneOrFail({
      where: { id: closingId },
      relations: ['allocations'],
    });
  }

  listClosings(): Promise<DailyCashClosingEntity[]> {
    return this.closingRepo.find({
      relations: ['allocations'],
      order: { closingDate: 'DESC' },
      take: 60,
    });
  }

  async getCashFlowByDateRange(startDate?: string, endDate?: string) {
    const today = getManilaBusinessDate();
    const from = startDate || today;
    const to = endDate || today;
    const txs = await this.cashTxRepo.find({
      where: { status: CashTransactionStatus.POSTED },
      relations: ['businessUnit'],
      order: { occurredAt: 'DESC' },
    });

    const totalIn = sumMoney(
      txs.filter((t) => t.direction === CashDirection.IN).map((t) => t.amount),
    );
    const totalOut = sumMoney(
      txs.filter((t) => t.direction === CashDirection.OUT).map((t) => t.amount),
    );

    return {
      startDate: from,
      endDate: to,
      totalIn,
      totalOut,
      netCashBalance: addMoney(totalIn, subMoney('0.00', totalOut)),
      transactionCount: txs.length,
    };
  }
}
