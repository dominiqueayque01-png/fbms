import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';
import { OperatingPeriodEntity } from '../../business-units/entities/operating-period.entity';
import { MenuItemEntity } from '../../menu/entities/menu-item.entity';
import { UnitOfMeasureEntity } from '../../products/entities/unit-of-measure.entity';
import { ProductionAdjustmentEntity } from './production-adjustment.entity';

@Entity({ name: 'production_batches' })
@Index('idx_production_batches_bu_date', ['businessUnitId', 'businessDate'])
export class ProductionBatchEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_unit_id', type: 'uuid' })
  businessUnitId: string;

  @Column({ name: 'operating_period_id', type: 'uuid', nullable: true })
  operatingPeriodId: string | null;

  @Column({ name: 'menu_item_id', type: 'uuid', nullable: true })
  menuItemId: string | null;

  @Column({ name: 'product_label', type: 'varchar', length: 140 })
  productLabel: string;

  @Column({ name: 'business_date', type: 'date' })
  businessDate: string;

  @Column({ name: 'quantity_produced', type: 'numeric', precision: 12, scale: 3 })
  quantityProduced: string;

  @Column({ name: 'unit_id', type: 'uuid' })
  unitId: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'recorded_by_user_id', type: 'uuid' })
  recordedByUserId: string;

  @CreateDateColumn({ name: 'produced_at', type: 'timestamptz' })
  producedAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => BusinessUnitEntity, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity;

  @ManyToOne(() => OperatingPeriodEntity, { eager: true, nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'operating_period_id' })
  operatingPeriod: OperatingPeriodEntity | null;

  @ManyToOne(() => MenuItemEntity, { eager: true, nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'menu_item_id' })
  menuItem: MenuItemEntity | null;

  @ManyToOne(() => UnitOfMeasureEntity, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' })
  unit: UnitOfMeasureEntity;

  @OneToMany(() => ProductionAdjustmentEntity, (adj) => adj.batch, { eager: true })
  adjustments: ProductionAdjustmentEntity[];
}
