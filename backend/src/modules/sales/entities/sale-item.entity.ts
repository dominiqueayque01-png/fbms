import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { SaleEntity } from './sale.entity';

@Entity({ name: 'sale_items' })
export class SaleItemEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sale_id', type: 'uuid' })
  saleId: string;

  @Column({ name: 'menu_item_serving_id', type: 'uuid', nullable: true })
  menuItemServingId: string | null;

  @Column({ name: 'inventory_item_id', type: 'uuid', nullable: true })
  inventoryItemId: string | null;

  @Column({ name: 'item_name_snapshot', type: 'varchar', length: 140 })
  itemNameSnapshot: string;

  @Column({ name: 'serving_name_snapshot', type: 'varchar', length: 80, nullable: true })
  servingNameSnapshot: string | null;

  @Column({ name: 'unit_price_snapshot', type: 'numeric', precision: 12, scale: 2 })
  unitPriceSnapshot: string;

  @Column({ type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'line_total', type: 'numeric', precision: 12, scale: 2 })
  lineTotal: string;

  @ManyToOne(() => SaleEntity, (sale) => sale.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sale_id' })
  sale: SaleEntity;
}
