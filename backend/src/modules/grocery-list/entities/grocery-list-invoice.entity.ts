import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export interface GroceryInvoiceItemSnapshot {
  name: string;
  budgetAmount: string;
  notes: string | null;
  isAlwaysInList: boolean;
  isBought: boolean;
}

@Entity('grocery_list_invoices')
export class GroceryListInvoiceEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'invoice_date', type: 'date' })
  invoiceDate!: string;

  @Column({ name: 'items_json', type: 'jsonb', default: () => "'[]'::jsonb" })
  items!: GroceryInvoiceItemSnapshot[];

  @Column({ name: 'item_count', type: 'integer', default: 0 })
  itemCount!: number;

  @Column({ name: 'ingredients_subtotal', type: 'numeric', precision: 12, scale: 2, default: '0.00' })
  ingredientsSubtotal!: string;

  @Column({ name: 'fare_amount', type: 'numeric', precision: 12, scale: 2, default: '0.00' })
  fareAmount!: string;

  @Column({ name: 'total_budget', type: 'numeric', precision: 12, scale: 2, default: '0.00' })
  totalBudget!: string;

  @Column({ name: 'output_type', type: 'varchar', length: 16, default: 'PDF' })
  outputType!: 'PDF' | 'COPY_TEXT';

  @Column({ name: 'prepared_by_name', type: 'varchar', length: 160, nullable: true })
  preparedByName!: string | null;

  @Column({ name: 'created_by_user_id', type: 'uuid', nullable: true })
  createdByUserId!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
