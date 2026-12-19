import { MigrationInterface, QueryRunner } from 'typeorm';

export class GroceryListHistory1734512400000 implements MigrationInterface {
  name = 'GroceryListHistory1734512400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "grocery_list_invoices" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "invoice_date" date NOT NULL,
        "items_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "item_count" integer NOT NULL DEFAULT 0,
        "ingredients_subtotal" numeric(12,2) NOT NULL DEFAULT 0,
        "fare_amount" numeric(12,2) NOT NULL DEFAULT 0,
        "total_budget" numeric(12,2) NOT NULL DEFAULT 0,
        "output_type" character varying(16) NOT NULL DEFAULT 'PDF',
        "prepared_by_name" character varying(160),
        "created_by_user_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_grocery_list_invoices" PRIMARY KEY ("id"),
        CONSTRAINT "FK_grocery_list_invoices_created_by" FOREIGN KEY ("created_by_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_grocery_list_invoices_date_created"
      ON "grocery_list_invoices" ("invoice_date" DESC, "created_at" DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_grocery_list_invoices_date_created";`);
    await queryRunner.query(`DROP TABLE "grocery_list_invoices";`);
  }
}
