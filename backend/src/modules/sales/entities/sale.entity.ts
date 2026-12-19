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
import { PaymentEntity } from './payment.entity';
import { SaleItemEntity } from './sale-item.entity';

export enum PaymentStatus {
  UNPAID = 'UNPAID',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  PAID = 'PAID',
}

export enum SaleRecordStatus {
  ACTIVE = 'ACTIVE',
  VOIDED = 'VOIDED',
}

@Entity({ name: 'sales' })
@Index('idx_sales_bu_date', ['businessUnitId', 'businessDate'])
export class SaleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_unit_id', type: 'uuid' })
  businessUnitId: string;

  @Column({ name: 'operating_period_id', type: 'uuid', nullable: true })
  operatingPeriodId: string | null;

  @Column({ name: 'business_date', type: 'date' })
  businessDate: string;

  @Column({ name: 'customer_reference', type: 'varchar', length: 120, nullable: true })
  customerReference: string | null;

  @Column({ name: 'total_amount', type: 'numeric', precision: 12, scale: 2 })
  totalAmount: string;

  @Column({ name: 'payment_status', type: 'varchar', length: 24, default: PaymentStatus.UNPAID })
  paymentStatus: PaymentStatus;

  @Column({ type: 'varchar', length: 20, default: SaleRecordStatus.ACTIVE })
  status: SaleRecordStatus;

  @Column({ name: 'void_reason', type: 'text', nullable: true })
  voidReason: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'recorded_by_user_id', type: 'uuid' })
  recordedByUserId: string;

  @Column({ name: 'on_behalf_of_staff_id', type: 'uuid', nullable: true })
  onBehalfOfStaffId: string | null;

  @Column({ name: 'voided_by_user_id', type: 'uuid', nullable: true })
  voidedByUserId: string | null;

  @Column({ name: 'voided_at', type: 'timestamptz', nullable: true })
  voidedAt: Date | null;

  @CreateDateColumn({ name: 'sold_at', type: 'timestamptz' })
  soldAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => BusinessUnitEntity, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity;

  @ManyToOne(() => OperatingPeriodEntity, { eager: true, nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'operating_period_id' })
  operatingPeriod: OperatingPeriodEntity | null;

  @OneToMany(() => SaleItemEntity, (item) => item.sale, { eager: true, cascade: true })
  items: SaleItemEntity[];

  @OneToMany(() => PaymentEntity, (payment) => payment.sale, { eager: true })
  payments: PaymentEntity[];
}
