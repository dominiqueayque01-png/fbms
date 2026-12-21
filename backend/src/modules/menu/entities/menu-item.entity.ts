import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';
import { MenuCategoryEntity } from './menu-category.entity';
import { MenuItemServingEntity } from './menu-item-serving.entity';

export enum MenuAvailabilityPeriod {
  BREAKFAST = 'BREAKFAST',
  LUNCH = 'LUNCH',
  ALL_DAY = 'ALL_DAY',
}

@Entity({ name: 'menu_items' })
export class MenuItemEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_unit_id', type: 'uuid' })
  businessUnitId: string;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({
    name: 'availability_period',
    type: 'varchar',
    length: 30,
    default: MenuAvailabilityPeriod.ALL_DAY,
  })
  availabilityPeriod: MenuAvailabilityPeriod;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'available_for_date', type: 'date', nullable: true })
  availableForDate: string | null;

  @Column({ name: 'is_everyday_item', type: 'boolean', default: false })
  isEverydayItem: boolean;

  @Column({ name: 'image_url', type: 'text', nullable: true })
  imageUrl: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => BusinessUnitEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity;

  @ManyToOne(() => MenuCategoryEntity, (cat) => cat.items, { eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category: MenuCategoryEntity;

  @OneToMany(() => MenuItemServingEntity, (serving) => serving.menuItem, {
    eager: true,
    cascade: true,
  })
  servings: MenuItemServingEntity[];
}
