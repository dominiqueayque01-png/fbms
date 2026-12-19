import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ProductionBatchEntity } from './production-batch.entity';

export enum ProductionAdjustmentType {
  SOLD = 'SOLD',
  FAMILY_CONSUMPTION = 'FAMILY_CONSUMPTION',
  SPOILED = 'SPOILED',
  OTHER_DEDUCTION = 'OTHER_DEDUCTION',
  ADMIN_CORRECTION = 'ADMIN_CORRECTION',
}

@Entity({ name: 'production_adjustments' })
export class ProductionAdjustmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'batch_id', type: 'uuid' })
  batchId: string;

  @Column({ name: 'adjustment_type', type: 'varchar', length: 30 })
  adjustmentType: ProductionAdjustmentType;

  @Column({ type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({ name: 'approved_by_user_id', type: 'uuid', nullable: true })
  approvedByUserId: string | null;

  @Column({ name: 'recorded_by_user_id', type: 'uuid' })
  recordedByUserId: string;

  @CreateDateColumn({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @ManyToOne(() => ProductionBatchEntity, (batch) => batch.adjustments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'batch_id' })
  batch: ProductionBatchEntity;
}
