import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { MenuItemServingEntity } from './menu-item-serving.entity';

@Entity({ name: 'menu_serving_price_history' })
export class MenuServingPriceHistoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'menu_item_serving_id', type: 'uuid' })
  menuItemServingId: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  price: string;

  @CreateDateColumn({ name: 'effective_from', type: 'timestamptz' })
  effectiveFrom: Date;

  @Column({ name: 'changed_by_user_id', type: 'uuid', nullable: true })
  changedByUserId: string | null;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @ManyToOne(() => MenuItemServingEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'menu_item_serving_id' })
  serving: MenuItemServingEntity;
}
