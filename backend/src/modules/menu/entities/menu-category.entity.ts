import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';
import { MenuItemEntity } from './menu-item.entity';

@Entity({ name: 'menu_categories' })
@Unique('uq_menu_categories_bu_name', ['businessUnitId', 'name'])
export class MenuCategoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'business_unit_id', type: 'uuid' })
  businessUnitId: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ name: 'sort_order', type: 'int', default: 1 })
  sortOrder: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => BusinessUnitEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity;

  @OneToMany(() => MenuItemEntity, (item) => item.category)
  items: MenuItemEntity[];
}
