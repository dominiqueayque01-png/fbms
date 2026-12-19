import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { UserEntity } from './user.entity';
import { BusinessUnitEntity } from '../../business-units/entities/business-unit.entity';

@Entity({ name: 'user_business_unit_access' })
export class UserBusinessUnitAccessEntity {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @PrimaryColumn({ name: 'business_unit_id', type: 'uuid' })
  businessUnitId: string;

  @Column({ name: 'can_read', type: 'boolean', default: true })
  canRead: boolean;

  @Column({ name: 'can_write', type: 'boolean', default: false })
  canWrite: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => UserEntity, (user) => user.businessUnitAccess, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity;

  @ManyToOne(() => BusinessUnitEntity, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_unit_id' })
  businessUnit: BusinessUnitEntity;
}
