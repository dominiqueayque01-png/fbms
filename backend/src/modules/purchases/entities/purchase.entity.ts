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
import { AllocationScope } from '../../../common/constants/domain.constants';
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';
import { PaymentMethodEntity } from '../../sales/entities/payment-method.entity';
import { PaymentStatus } from '../../sales/entities/sale.entity';
import { PurchaseItemEntity } from './purchase-item.entity';

export enum PurchaseRecordStatus {
  ACTIVE = 'ACTIVE',
  VOIDED = 'VOIDED',
}

@Entity({ name: 'purchases' })
@Index('idx_purchases_date', ['purchaseDate'])
export class PurchaseEntity {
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

  @Column({ name: 'purchase_date', type: 'date' })
  purchaseDate: string;

  @Column({ name: 'supplier_name', type: 'varchar', length: 140, nullable: true })
  supplierName: string | null;

  @Column({ name: 'total_amount', type: 'numeric', precision: 12, scale: 2 })
  totalAmount: string;

  @Column({ name: 'amount_paid', type: 'numeric', precision: 12, scale: 2, default: '0.00' })
  amountPaid: string;

  @Column({ name: 'payment_status', type: 'varchar', length: 24, default: PaymentStatus.PAID })
  paymentStatus: PaymentStatus;

  @Column({ name: 'payment_method_id', type: 'uuid', nullable: true })
  paymentMethodId: string | null;

  @Column({ name: 'receipt_reference', type: 'varchar', length: 120, nullable: true })
  receiptReference: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 20, default: PurchaseRecordStatus.ACTIVE })
  status: PurchaseRecordStatus;

  @Column({ name: 'void_reason', type: 'text', nullable: true })
  voidReason: string | null;

  @Column({ name: 'recorded_by_user_id', type: 'uuid' })
  recordedByUserId: string;

  @Column({ name: 'voided_by_user_id', type: 'uuid', nullable: true })
  voidedByUserId: string | null;

  @Column({ name: 'voided_at', type: 'timestamptz', nullable: true })
  voidedAt: Date | null;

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

  @OneToMany(() => PurchaseItemEntity, (item) => item.purchase, { eager: true, cascade: true })
  items: PurchaseItemEntity[];
}
