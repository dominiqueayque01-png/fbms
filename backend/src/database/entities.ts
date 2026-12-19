import { PermissionEntity } from '../modules/users/entities/permission.entity';
import { RoleEntity } from '../modules/users/entities/role.entity';
import { UserEntity } from '../modules/users/entities/user.entity';
import { UserBusinessUnitAccessEntity } from '../modules/users/entities/user-business-unit-access.entity';
import { StaffAssignmentEntity } from '../modules/users/entities/staff-assignment.entity';
import { BusinessUnitEntity } from '../modules/business-units/entities/business-unit.entity';
import { OperatingPeriodEntity } from '../modules/business-units/entities/operating-period.entity';
import { CashAccountEntity } from '../modules/cash/entities/cash-account.entity';
import { AuditLogEntity } from '../modules/audit/entities/audit-log.entity';
import { IdempotencyKeyEntity } from '../common/idempotency/idempotency-key.entity';
import { MenuCategoryEntity } from '../modules/menu/entities/menu-category.entity';
import { MenuItemEntity } from '../modules/menu/entities/menu-item.entity';
import { MenuItemServingEntity } from '../modules/menu/entities/menu-item-serving.entity';
import { MenuServingPriceHistoryEntity } from '../modules/menu/entities/menu-serving-price-history.entity';
import { UnitOfMeasureEntity } from '../modules/products/entities/unit-of-measure.entity';
import { InventoryItemEntity } from '../modules/products/entities/inventory-item.entity';
import { InventoryMovementEntity } from '../modules/products/entities/inventory-movement.entity';
import { PaymentMethodEntity } from '../modules/sales/entities/payment-method.entity';
import { SaleEntity } from '../modules/sales/entities/sale.entity';
import { SaleItemEntity } from '../modules/sales/entities/sale-item.entity';
import { PaymentEntity } from '../modules/sales/entities/payment.entity';
import { DailySalesSummaryEntity } from '../modules/sales/entities/daily-sales-summary.entity';
import { PurchaseEntity } from '../modules/purchases/entities/purchase.entity';
import { PurchaseItemEntity } from '../modules/purchases/entities/purchase-item.entity';
import { ProductionBatchEntity } from '../modules/production/entities/production-batch.entity';
import { ProductionAdjustmentEntity } from '../modules/production/entities/production-adjustment.entity';
import { InternalConsumptionEntity } from '../modules/internal-consumption/entities/internal-consumption.entity';
import { ExpenseEntity } from '../modules/finance/entities/expense.entity';
import { BillEntity } from '../modules/finance/entities/bill.entity';
import { CashTransactionEntity } from '../modules/finance/entities/cash-transaction.entity';
import { DailyCashClosingEntity } from '../modules/finance/entities/daily-cash-closing.entity';
import { FundAllocationEntity } from '../modules/finance/entities/fund-allocation.entity';
import { GroceryListItemEntity } from '../modules/grocery-list/entities/grocery-list-item.entity';
import { GroceryListInvoiceEntity } from '../modules/grocery-list/entities/grocery-list-invoice.entity';

export const DATABASE_ENTITIES = [
  PermissionEntity,
  RoleEntity,
  UserEntity,
  UserBusinessUnitAccessEntity,
  StaffAssignmentEntity,
  BusinessUnitEntity,
  OperatingPeriodEntity,
  CashAccountEntity,
  AuditLogEntity,
  IdempotencyKeyEntity,
  MenuCategoryEntity,
  MenuItemEntity,
  MenuItemServingEntity,
  MenuServingPriceHistoryEntity,
  UnitOfMeasureEntity,
  InventoryItemEntity,
  InventoryMovementEntity,
  PaymentMethodEntity,
  SaleEntity,
  SaleItemEntity,
  PaymentEntity,
  DailySalesSummaryEntity,
  PurchaseEntity,
  PurchaseItemEntity,
  ProductionBatchEntity,
  ProductionAdjustmentEntity,
  InternalConsumptionEntity,
  ExpenseEntity,
  BillEntity,
  CashTransactionEntity,
  DailyCashClosingEntity,
  FundAllocationEntity,
  GroceryListItemEntity,
  GroceryListInvoiceEntity,
];
