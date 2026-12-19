import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('grocery_list_items')
export class GroceryListItemEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 160 })
  name!: string;

  @Column({ name: 'budget_amount', type: 'numeric', precision: 12, scale: 2, default: '0.00' })
  budgetAmount!: string;

  @Column({ name: 'is_bought', type: 'boolean', default: false })
  isBought!: boolean;

  @Column({ name: 'is_always_in_list', type: 'boolean', default: false })
  isAlwaysInList!: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  notes!: string | null;

  @Column({ name: 'created_by_user_id', type: 'uuid', nullable: true })
  createdByUserId!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
