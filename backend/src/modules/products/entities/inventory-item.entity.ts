import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';
import { UnitOfMeasureEntity } from './unit-of-measure.entity';

export enum InventoryItemKind {
  MERCHANDISE = 'MERCHANDISE',
  INGREDIENT = 'INGREDIENT',
  SUPPLY = 'SUPPLY',
}

@Entity({ name: 'inventory_items' })
export class InventoryItemEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_unit_id', type: 'uuid' })
  businessUnitId: string;

  @Column({
    name: 'item_kind',
    type: 'varchar',
    length: 30,
    default: InventoryItemKind.MERCHANDISE,
  })
  itemKind: InventoryItemKind;

  @Column({ type: 'varchar', length: 140 })
  name: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  category: string | null;

  @Column({ name: 'base_unit_id', type: 'uuid' })
  baseUnitId: string;

  @Column({ name: 'purchase_unit_id', type: 'uuid' })
  purchaseUnitId: string;

  @Column({
    name: 'conversion_factor',
    type: 'numeric',
    precision: 12,
    scale: 4,
    default: '1.0000',
  })
  conversionFactor: string;

  @Column({ name: 'purchase_cost', type: 'numeric', precision: 12, scale: 2, default: '0.00' })
  purchaseCost: string;

  @Column({ name: 'selling_price', type: 'numeric', precision: 12, scale: 2, default: '0.00' })
  sellingPrice: string;

  @Column({ name: 'reorder_level', type: 'numeric', precision: 12, scale: 4, default: '0.0000' })
  reorderLevel: string;

  @Column({ name: 'expiry_date', type: 'date', nullable: true })
  expiryDate: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => BusinessUnitEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity;

  @ManyToOne(() => UnitOfMeasureEntity, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'base_unit_id' })
  baseUnit: UnitOfMeasureEntity;

  @ManyToOne(() => UnitOfMeasureEntity, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'purchase_unit_id' })
  purchaseUnit: UnitOfMeasureEntity;
}
