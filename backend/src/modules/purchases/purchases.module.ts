import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { InventoryItemEntity } from '../products/entities/inventory-item.entity';
import { InventoryMovementEntity } from '../products/entities/inventory-movement.entity';
import { PaymentMethodEntity } from '../sales/entities/payment-method.entity';
import { PurchaseItemEntity } from './entities/purchase-item.entity';
import { PurchaseEntity } from './entities/purchase.entity';
import { PurchasesController } from './purchases.controller';
import { PurchasesService } from './purchases.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PurchaseEntity,
      PurchaseItemEntity,
      BusinessUnitEntity,
      InventoryItemEntity,
      InventoryMovementEntity,
      PaymentMethodEntity,
    ]),
  ],
  controllers: [PurchasesController],
  providers: [PurchasesService],
  exports: [PurchasesService],
})
export class PurchasesModule {}
