import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AllocationScope } from '../../../common/constants/domain.constants';
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';
import { CashAccountEntity } from '../../cash/entities/cash-account.entity';

export enum CashDirection {
  IN = 'IN',
  OUT = 'OUT',
}

export enum CashTransactionCategory {
  OPENING_BALANCE = 'OPENING_BALANCE',
  SALE_COLLECTION = 'SALE_COLLECTION',
  PURCHASE_PAYMENT = 'PURCHASE_PAYMENT',
  EXPENSE_PAYMENT = 'EXPENSE_PAYMENT',
  BILL_PAYMENT = 'BILL_PAYMENT',
  EXTERNAL_SAVINGS_DEPOSIT = 'EXTERNAL_SAVINGS_DEPOSIT',
  CASH_ADJUSTMENT = 'CASH_ADJUSTMENT',
}

export enum CashTransactionStatus {
  POSTED = 'POSTED',
  REVERSED = 'REVERSED',
}

@Entity({ name: 'cash_transactions' })
@Index('idx_cash_transactions_account_date', ['cashAccountId', 'occurredAt'])
export class CashTransactionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'cash_account_id', type: 'uuid' })
  cashAccountId: string;

  @Column({
    name: 'allocation_scope',
    type: 'varchar',
    length: 20,
    default: AllocationScope.SHARED,
  })
  allocationScope: AllocationScope;

  @Column({ name: 'business_unit_id', type: 'uuid', nullable: true })
  businessUnitId: string | null;

  @Column({ type: 'varchar', length: 8 })
  direction: CashDirection;

  @Column({ type: 'varchar', length: 40 })
  category: CashTransactionCategory;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount: string;

  @Column({ name: 'source_type', type: 'varchar', length: 40, nullable: true })
  sourceType: string | null;

  @Column({ name: 'source_id', type: 'uuid', nullable: true })
  sourceId: string | null;

  @Column({ type: 'varchar', length: 20, default: CashTransactionStatus.POSTED })
  status: CashTransactionStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'recorded_by_user_id', type: 'uuid' })
  recordedByUserId: string;

  @CreateDateColumn({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @ManyToOne(() => CashAccountEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cash_account_id' })
  cashAccount: CashAccountEntity;

  @ManyToOne(() => BusinessUnitEntity, { eager: true, nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity | null;
}
