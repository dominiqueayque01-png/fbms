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
import { InventoryItemEntity } from '../../products/entities/inventory-item.entity';
import { StaffAssignmentEntity } from '../../users/entities/staff-assignment.entity';

export enum InternalDestinationPurpose {
  KARINDERYA_COOKING = 'KARINDERYA_COOKING',
  KARINDERYA_CLEANING = 'KARINDERYA_CLEANING',
  HOUSEHOLD_WITHDRAWAL = 'HOUSEHOLD_WITHDRAWAL',
  OTHER_INTERNAL = 'OTHER_INTERNAL',
}

export enum InternalAccountingClassification {
  INGREDIENT_COST = 'INGREDIENT_COST',
  OPERATING_EXPENSE = 'OPERATING_EXPENSE',
  OWNER_WITHDRAWAL = 'OWNER_WITHDRAWAL',
  OTHER = 'OTHER',
}

@Entity({ name: 'internal_consumptions' })
@Index('idx_internal_consumptions_date', ['consumptionDate'])
export class InternalConsumptionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'source_business_unit_id', type: 'uuid' })
  sourceBusinessUnitId: string;

  @Column({ name: 'destination_business_unit_id', type: 'uuid', nullable: true })
  destinationBusinessUnitId: string | null;

  @Column({ name: 'destination_purpose', type: 'varchar', length: 32 })
  destinationPurpose: InternalDestinationPurpose;

  @Column({ name: 'accounting_classification', type: 'varchar', length: 32 })
  accountingClassification: InternalAccountingClassification;

  @Column({ name: 'inventory_item_id', type: 'uuid' })
  inventoryItemId: string;

  @Column({ name: 'quantity_base', type: 'numeric', precision: 12, scale: 4 })
  quantityBase: string;

  @Column({ name: 'unit_cost_basis', type: 'numeric', precision: 12, scale: 4 })
  unitCostBasis: string;

  @Column({ name: 'total_cost', type: 'numeric', precision: 12, scale: 2 })
  totalCost: string;

  @Column({ name: 'consumption_date', type: 'date' })
  consumptionDate: string;

  @Column({ name: 'responsible_staff_id', type: 'uuid', nullable: true })
  responsibleStaffId: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'recorded_by_user_id', type: 'uuid' })
  recordedByUserId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => BusinessUnitEntity, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'source_business_unit_id' })
  sourceBusinessUnit: BusinessUnitEntity;

  @ManyToOne(() => BusinessUnitEntity, { eager: true, nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'destination_business_unit_id' })
  destinationBusinessUnit: BusinessUnitEntity | null;

  @ManyToOne(() => InventoryItemEntity, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'inventory_item_id' })
  inventoryItem: InventoryItemEntity;

  @ManyToOne(() => StaffAssignmentEntity, { eager: true, nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'responsible_staff_id' })
  responsibleStaff: StaffAssignmentEntity | null;
}
