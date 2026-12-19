import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { CashAccountEntity } from '../../cash/entities/cash-account.entity';
import { FundAllocationEntity } from './fund-allocation.entity';

@Entity({ name: 'daily_cash_closings' })
export class DailyCashClosingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'cash_account_id', type: 'uuid' })
  cashAccountId: string;

  @Column({ name: 'closing_date', type: 'date', unique: true })
  closingDate: string;

  @Column({ name: 'opening_working_capital', type: 'numeric', precision: 12, scale: 2 })
  openingWorkingCapital: string;

  @Column({ name: 'expected_cash_balance', type: 'numeric', precision: 12, scale: 2 })
  expectedCashBalance: string;

  @Column({ name: 'counted_cash_balance', type: 'numeric', precision: 12, scale: 2 })
  countedCashBalance: string;

  @Column({ name: 'discrepancy_amount', type: 'numeric', precision: 12, scale: 2 })
  discrepancyAmount: string;

  @Column({ name: 'discrepancy_explanation', type: 'text', nullable: true })
  discrepancyExplanation: string | null;

  @Column({ name: 'savings_allocated', type: 'numeric', precision: 12, scale: 2, default: '0.00' })
  savingsAllocated: string;

  @Column({ name: 'grocery_allocated', type: 'numeric', precision: 12, scale: 2, default: '0.00' })
  groceryAllocated: string;

  @Column({ name: 'bills_allocated', type: 'numeric', precision: 12, scale: 2, default: '0.00' })
  billsAllocated: string;

  @Column({ name: 'closing_working_capital', type: 'numeric', precision: 12, scale: 2 })
  closingWorkingCapital: string;

  @Column({ name: 'closed_by_user_id', type: 'uuid' })
  closedByUserId: string;

  @CreateDateColumn({ name: 'closed_at', type: 'timestamptz' })
  closedAt: Date;

  @ManyToOne(() => CashAccountEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cash_account_id' })
  cashAccount: CashAccountEntity;

  @OneToMany(() => FundAllocationEntity, (a) => a.dailyCashClosing, { eager: true, cascade: true })
  allocations: FundAllocationEntity[];
}
