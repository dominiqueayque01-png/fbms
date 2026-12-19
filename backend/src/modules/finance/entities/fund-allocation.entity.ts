import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { DailyCashClosingEntity } from './daily-cash-closing.entity';

export enum FundType {
  SAVINGS = 'SAVINGS',
  GROCERY = 'GROCERY',
  BILLS = 'BILLS',
  WORKING_CAPITAL = 'WORKING_CAPITAL',
}

@Entity({ name: 'fund_allocations' })
export class FundAllocationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'daily_cash_closing_id', type: 'uuid' })
  dailyCashClosingId: string;

  @Column({ name: 'fund_type', type: 'varchar', length: 30 })
  fundType: FundType;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount: string;

  @Column({ name: 'is_physical_outflow', type: 'boolean', default: false })
  isPhysicalOutflow: boolean;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => DailyCashClosingEntity, (c) => c.allocations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'daily_cash_closing_id' })
  dailyCashClosing: DailyCashClosingEntity;
}
