import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { InventoryItemEntity } from '../../products/entities/inventory-item.entity';
import { UnitOfMeasureEntity } from '../../products/entities/unit-of-measure.entity';
import { PurchaseEntity } from './purchase.entity';

@Entity({ name: 'purchase_items' })
export class PurchaseItemEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'purchase_id', type: 'uuid' })
  purchaseId: string;

  @Column({ name: 'inventory_item_id', type: 'uuid' })
  inventoryItemId: string;

  @Column({ name: 'purchase_quantity', type: 'numeric', precision: 12, scale: 4 })
  purchaseQuantity: string;

  @Column({ name: 'purchase_unit_id', type: 'uuid' })
  purchaseUnitId: string;

  @Column({ name: 'conversion_factor_applied', type: 'numeric', precision: 12, scale: 4 })
  conversionFactorApplied: string;

  @Column({ name: 'base_quantity_added', type: 'numeric', precision: 12, scale: 4 })
  baseQuantityAdded: string;

  @Column({ name: 'unit_cost', type: 'numeric', precision: 12, scale: 2 })
  unitCost: string;

  @Column({ name: 'line_total', type: 'numeric', precision: 12, scale: 2 })
  lineTotal: string;

  @ManyToOne(() => PurchaseEntity, (p) => p.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'purchase_id' })
  purchase: PurchaseEntity;

  @ManyToOne(() => InventoryItemEntity, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'inventory_item_id' })
  inventoryItem: InventoryItemEntity;

  @ManyToOne(() => UnitOfMeasureEntity, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'purchase_unit_id' })
  purchaseUnit: UnitOfMeasureEntity;
}
