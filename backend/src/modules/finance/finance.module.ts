import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CashAccountEntity } from '../cash/entities/cash-account.entity';
import { BillEntity } from './entities/bill.entity';
import { CashTransactionEntity } from './entities/cash-transaction.entity';
import { DailyCashClosingEntity } from './entities/daily-cash-closing.entity';
import { ExpenseEntity } from './entities/expense.entity';
import { FundAllocationEntity } from './entities/fund-allocation.entity';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ExpenseEntity,
      BillEntity,
      CashAccountEntity,
      CashTransactionEntity,
      DailyCashClosingEntity,
      FundAllocationEntity,
    ]),
  ],
  controllers: [FinanceController],
  providers: [FinanceService],
  exports: [FinanceService],
})
export class FinanceModule {}
