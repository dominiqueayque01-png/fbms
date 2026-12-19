import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { MenuItemEntity } from './menu-item.entity';

@Entity({ name: 'menu_item_servings' })
@Unique('uq_menu_item_servings_item_name', ['menuItemId', 'servingName'])
export class MenuItemServingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'menu_item_id', type: 'uuid' })
  menuItemId: string;

  @Column({ name: 'serving_name', type: 'varchar', length: 80 })
  servingName: string;

  @Column({ name: 'current_price', type: 'numeric', precision: 12, scale: 2 })
  currentPrice: string;

  @Column({ name: 'sort_order', type: 'int', default: 1 })
  sortOrder: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => MenuItemEntity, (item) => item.servings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'menu_item_id' })
  menuItem: MenuItemEntity;
}
