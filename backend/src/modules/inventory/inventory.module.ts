import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { InventoryItemEntity } from '../products/entities/inventory-item.entity';
import { InventoryMovementEntity } from '../products/entities/inventory-movement.entity';
import { ProductsModule } from '../products/products.module';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

@Module({
  imports: [
    ProductsModule,
    TypeOrmModule.forFeature([BusinessUnitEntity, InventoryItemEntity, InventoryMovementEntity]),
  ],
  controllers: [InventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
