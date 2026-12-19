import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AllocationScope } from '../../../common/constants/domain.constants';
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';
import { PaymentMethodEntity } from '../../sales/entities/payment-method.entity';

export enum ExpensePaymentStatus {
  PAID = 'PAID',
  UNPAID = 'UNPAID',
}

export enum ExpenseRecordStatus {
  ACTIVE = 'ACTIVE',
  VOIDED = 'VOIDED',
}

@Entity({ name: 'expenses' })
@Index('idx_expenses_date', ['expenseDate'])
export class ExpenseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    name: 'allocation_scope',
    type: 'varchar',
    length: 20,
    default: AllocationScope.BUSINESS_UNIT,
  })
  allocationScope: AllocationScope;

  @Column({ name: 'business_unit_id', type: 'uuid', nullable: true })
  businessUnitId: string | null;

  @Column({ name: 'expense_date', type: 'date' })
  expenseDate: string;

  @Column({ type: 'varchar', length: 80 })
  category: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount: string;

  @Column({
    name: 'payment_status',
    type: 'varchar',
    length: 20,
    default: ExpensePaymentStatus.PAID,
  })
  paymentStatus: ExpensePaymentStatus;

  @Column({ name: 'payment_date', type: 'date', nullable: true })
  paymentDate: string | null;

  @Column({ name: 'payment_method_id', type: 'uuid', nullable: true })
  paymentMethodId: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 20, default: ExpenseRecordStatus.ACTIVE })
  status: ExpenseRecordStatus;

  @Column({ name: 'recorded_by_user_id', type: 'uuid' })
  recordedByUserId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => BusinessUnitEntity, { eager: true, nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity | null;

  @ManyToOne(() => PaymentMethodEntity, { eager: true, nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'payment_method_id' })
  paymentMethod: PaymentMethodEntity | null;
}
