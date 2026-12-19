import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AllocationScope } from '../../../common/constants/domain.constants';
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';

export enum BillStatus {
  UNPAID = 'UNPAID',
  PAID = 'PAID',
}

@Entity({ name: 'bills' })
export class BillEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    name: 'allocation_scope',
    type: 'varchar',
    length: 20,
    default: AllocationScope.SHARED,
  })
  allocationScope: AllocationScope;

  @Column({ name: 'business_unit_id', type: 'uuid', nullable: true })
  businessUnitId: string | null;

  @Column({ name: 'bill_name', type: 'varchar', length: 120 })
  billName: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount: string;

  @Column({ name: 'due_date', type: 'date', nullable: true })
  dueDate: string | null;

  @Column({ name: 'payment_date', type: 'date', nullable: true })
  paymentDate: string | null;

  @Column({ type: 'varchar', length: 20, default: BillStatus.UNPAID })
  status: BillStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'recorded_by_user_id', type: 'uuid' })
  recordedByUserId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => BusinessUnitEntity, { eager: true, nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity | null;
}
