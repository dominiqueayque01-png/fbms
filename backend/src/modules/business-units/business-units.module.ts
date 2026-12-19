import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CashAccountEntity } from '../cash/entities/cash-account.entity';
import { BusinessUnitsController } from './business-units.controller';
import { BusinessUnitsService } from './business-units.service';
import { BusinessUnitEntity } from './entities/business-unit.entity';
import { OperatingPeriodEntity } from './entities/operating-period.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([BusinessUnitEntity, OperatingPeriodEntity, CashAccountEntity]),
  ],
  controllers: [BusinessUnitsController],
  providers: [BusinessUnitsService],
  exports: [BusinessUnitsService],
})
export class BusinessUnitsModule {}
