import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { MenuCategoryEntity } from './entities/menu-category.entity';
import { MenuItemServingEntity } from './entities/menu-item-serving.entity';
import { MenuItemEntity } from './entities/menu-item.entity';
import { MenuServingPriceHistoryEntity } from './entities/menu-serving-price-history.entity';
import { MenuController } from './menu.controller';
import { MenuService } from './menu.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BusinessUnitEntity,
      MenuCategoryEntity,
      MenuItemEntity,
      MenuItemServingEntity,
      MenuServingPriceHistoryEntity,
    ]),
  ],
  controllers: [MenuController],
  providers: [MenuService],
  exports: [MenuService],
})
export class MenuModule {}
