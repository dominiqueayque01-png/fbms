import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';
import { InventoryItemEntity } from './inventory-item.entity';

export enum InventoryMovementType {
  PURCHASE_RECEIPT = 'PURCHASE_RECEIPT',
  SALE_DEDUCTION = 'SALE_DEDUCTION',
  PRODUCTION_CONSUMPTION = 'PRODUCTION_CONSUMPTION',
  TRANSFER_OUT = 'TRANSFER_OUT',
  TRANSFER_IN = 'TRANSFER_IN',
  FAMILY_CONSUMPTION = 'FAMILY_CONSUMPTION',
  SPOILAGE = 'SPOILAGE',
  ADJUSTMENT = 'ADJUSTMENT',
  VOID_REVERSAL = 'VOID_REVERSAL',
}

@Entity({ name: 'inventory_movements' })
@Index('idx_inventory_movements_item', ['inventoryItemId', 'occurredAt'])
@Index('idx_inventory_movements_bu', ['businessUnitId', 'occurredAt'])
export class InventoryMovementEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_unit_id', type: 'uuid' })
  businessUnitId: string;

  @Column({ name: 'inventory_item_id', type: 'uuid' })
  inventoryItemId: string;

  @Column({ name: 'movement_type', type: 'varchar', length: 40 })
  movementType: InventoryMovementType;

  @Column({ name: 'quantity_delta_base', type: 'numeric', precision: 12, scale: 4 })
  quantityDeltaBase: string;

  @Column({ name: 'unit_cost_basis', type: 'numeric', precision: 12, scale: 4, nullable: true })
  unitCostBasis: string | null;

  @Column({ name: 'source_type', type: 'varchar', length: 40, nullable: true })
  sourceType: string | null;

  @Column({ name: 'source_id', type: 'uuid', nullable: true })
  sourceId: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'created_by_user_id', type: 'uuid', nullable: true })
  createdByUserId: string | null;

  @CreateDateColumn({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @ManyToOne(() => BusinessUnitEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity;

  @ManyToOne(() => InventoryItemEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'inventory_item_id' })
  inventoryItem: InventoryItemEntity;
}
