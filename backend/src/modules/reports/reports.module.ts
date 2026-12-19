import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BillEntity } from '../finance/entities/bill.entity';
import { CashTransactionEntity } from '../finance/entities/cash-transaction.entity';
import { DailyCashClosingEntity } from '../finance/entities/daily-cash-closing.entity';
import { ExpenseEntity } from '../finance/entities/expense.entity';
import { InternalConsumptionEntity } from '../internal-consumption/entities/internal-consumption.entity';
import { InventoryModule } from '../inventory/inventory.module';
import { ProductionModule } from '../production/production.module';
import { PurchaseEntity } from '../purchases/entities/purchase.entity';
import { DailySalesSummaryEntity } from '../sales/entities/daily-sales-summary.entity';
import { SaleEntity } from '../sales/entities/sale.entity';
import { SalesModule } from '../sales/sales.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [
    SalesModule,
    InventoryModule,
    ProductionModule,
    TypeOrmModule.forFeature([
      SaleEntity,
      DailySalesSummaryEntity,
      PurchaseEntity,
      ExpenseEntity,
      BillEntity,
      CashTransactionEntity,
      DailyCashClosingEntity,
      InternalConsumptionEntity,
    ]),
  ],
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
