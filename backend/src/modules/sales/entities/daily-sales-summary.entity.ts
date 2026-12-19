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
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';

export enum SummaryReconciliationMode {
  SUMMARY_ONLY_DAY = 'SUMMARY_ONLY_DAY',
  ADDITIONAL_UNITEMIZED = 'ADDITIONAL_UNITEMIZED',
}

export enum SummaryStatus {
  ACTIVE = 'ACTIVE',
  VOIDED = 'VOIDED',
}

@Entity({ name: 'daily_sales_summaries' })
@Index('idx_daily_sales_summaries_bu_date', ['businessUnitId', 'businessDate'])
export class DailySalesSummaryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_unit_id', type: 'uuid' })
  businessUnitId: string;

  @Column({ name: 'business_date', type: 'date' })
  businessDate: string;

  @Column({
    name: 'reconciliation_mode',
    type: 'varchar',
    length: 30,
    default: SummaryReconciliationMode.SUMMARY_ONLY_DAY,
  })
  reconciliationMode: SummaryReconciliationMode;

  @Column({ name: 'total_sales_amount', type: 'numeric', precision: 12, scale: 2 })
  totalSalesAmount: string;

  @Column({ name: 'total_collections_amount', type: 'numeric', precision: 12, scale: 2 })
  totalCollectionsAmount: string;

  @Column({ type: 'varchar', length: 20, default: SummaryStatus.ACTIVE })
  status: SummaryStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'recorded_by_user_id', type: 'uuid' })
  recordedByUserId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => BusinessUnitEntity, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity;
}
