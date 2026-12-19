import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { InventoryItemEntity } from '../products/entities/inventory-item.entity';
import { InventoryMovementEntity } from '../products/entities/inventory-movement.entity';
import { InternalConsumptionEntity } from './entities/internal-consumption.entity';
import { InternalConsumptionController } from './internal-consumption.controller';
import { InternalConsumptionService } from './internal-consumption.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      InternalConsumptionEntity,
      BusinessUnitEntity,
      InventoryItemEntity,
      InventoryMovementEntity,
    ]),
  ],
  controllers: [InternalConsumptionController],
  providers: [InternalConsumptionService],
  exports: [InternalConsumptionService],
})
export class InternalConsumptionModule {}
