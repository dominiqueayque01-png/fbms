import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { InventoryItemEntity } from './entities/inventory-item.entity';
import { InventoryMovementEntity } from './entities/inventory-movement.entity';
import { UnitOfMeasureEntity } from './entities/unit-of-measure.entity';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BusinessUnitEntity,
      UnitOfMeasureEntity,
      InventoryItemEntity,
      InventoryMovementEntity,
    ]),
  ],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
