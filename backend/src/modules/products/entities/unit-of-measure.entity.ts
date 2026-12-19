import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'units_of_measure' })
export class UnitOfMeasureEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 30, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 60 })
  name: string;
}
