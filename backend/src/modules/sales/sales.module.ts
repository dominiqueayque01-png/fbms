import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { OperatingPeriodEntity } from '../business-units/entities/operating-period.entity';
import { MenuItemServingEntity } from '../menu/entities/menu-item-serving.entity';
import { InventoryItemEntity } from '../products/entities/inventory-item.entity';
import { InventoryMovementEntity } from '../products/entities/inventory-movement.entity';
import { DailySalesSummaryEntity } from './entities/daily-sales-summary.entity';
import { PaymentMethodEntity } from './entities/payment-method.entity';
import { PaymentEntity } from './entities/payment.entity';
import { SaleItemEntity } from './entities/sale-item.entity';
import { SaleEntity } from './entities/sale.entity';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BusinessUnitEntity,
      OperatingPeriodEntity,
      MenuItemServingEntity,
      InventoryItemEntity,
      InventoryMovementEntity,
      PaymentMethodEntity,
      SaleEntity,
      SaleItemEntity,
      PaymentEntity,
      DailySalesSummaryEntity,
    ]),
  ],
  controllers: [SalesController],
  providers: [SalesService],
  exports: [SalesService],
})
export class SalesModule {}
