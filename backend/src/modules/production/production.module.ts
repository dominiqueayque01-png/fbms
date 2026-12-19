import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { UnitOfMeasureEntity } from '../products/entities/unit-of-measure.entity';
import { ProductionAdjustmentEntity } from './entities/production-adjustment.entity';
import { ProductionBatchEntity } from './entities/production-batch.entity';
import { ProductionController } from './production.controller';
import { ProductionService } from './production.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProductionBatchEntity,
      ProductionAdjustmentEntity,
      BusinessUnitEntity,
      UnitOfMeasureEntity,
    ]),
  ],
  controllers: [ProductionController],
  providers: [ProductionService],
  exports: [ProductionService],
})
export class ProductionModule {}
