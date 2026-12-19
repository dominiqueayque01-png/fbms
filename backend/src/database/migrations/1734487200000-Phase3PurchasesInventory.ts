import { MigrationInterface, QueryRunner } from 'typeorm';

export class Phase3PurchasesInventory1734487200000 implements MigrationInterface {
  name = 'Phase3PurchasesInventory1734487200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "purchases" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "allocation_scope" varchar(20) NOT NULL DEFAULT 'BUSINESS_UNIT',
        "business_unit_id" uuid,
        "purchase_date" date NOT NULL,
        "supplier_name" varchar(140),
        "total_amount" numeric(12,2) NOT NULL,
        "amount_paid" numeric(12,2) NOT NULL DEFAULT 0.00,
        "payment_status" varchar(24) NOT NULL DEFAULT 'PAID',
        "payment_method_id" uuid,
        "receipt_reference" varchar(120),
        "notes" text,
        "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
        "void_reason" text,
        "recorded_by_user_id" uuid NOT NULL,
        "voided_by_user_id" uuid,
        "voided_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_purchases" PRIMARY KEY ("id"),
        CONSTRAINT "chk_purchases_scope_bu" CHECK (
          ("allocation_scope" = 'BUSINESS_UNIT' AND "business_unit_id" IS NOT NULL)
          OR ("allocation_scope" = 'SHARED' AND "business_unit_id" IS NULL)
        ),
        CONSTRAINT "chk_purchases_total_nonneg" CHECK ("total_amount" >= 0),
        CONSTRAINT "chk_purchases_paid_nonneg" CHECK ("amount_paid" >= 0),
        CONSTRAINT "fk_purchases_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_purchases_method" FOREIGN KEY ("payment_method_id") REFERENCES "payment_methods"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_purchases_user" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_purchases_voided_by" FOREIGN KEY ("voided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);
    await queryRunner.query(`CREATE INDEX "idx_purchases_date" ON "purchases" ("purchase_date");`);

    await queryRunner.query(`
      CREATE TABLE "purchase_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "purchase_id" uuid NOT NULL,
        "inventory_item_id" uuid NOT NULL,
        "purchase_quantity" numeric(12,4) NOT NULL,
        "purchase_unit_id" uuid NOT NULL,
        "conversion_factor_applied" numeric(12,4) NOT NULL,
        "base_quantity_added" numeric(12,4) NOT NULL,
        "unit_cost" numeric(12,2) NOT NULL,
        "line_total" numeric(12,2) NOT NULL,
        CONSTRAINT "pk_purchase_items" PRIMARY KEY ("id"),
        CONSTRAINT "chk_purchase_items_qty_pos" CHECK ("purchase_quantity" > 0),
        CONSTRAINT "chk_purchase_items_factor_pos" CHECK ("conversion_factor_applied" > 0),
        CONSTRAINT "fk_purchase_items_purchase" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_purchase_items_item" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_purchase_items_unit" FOREIGN KEY ("purchase_unit_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "purchase_items";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "purchases";`);
  }
}
