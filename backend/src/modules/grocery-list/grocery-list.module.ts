import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { GroceryListItemEntity } from './entities/grocery-list-item.entity';
import { GroceryListInvoiceEntity } from './entities/grocery-list-invoice.entity';
import { GroceryListController } from './grocery-list.controller';
import { GroceryListService } from './grocery-list.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([GroceryListItemEntity, GroceryListInvoiceEntity]),
    AuditModule,
    RealtimeModule,
  ],
  controllers: [GroceryListController],
  providers: [GroceryListService],
  exports: [GroceryListService],
})
export class GroceryListModule {}
