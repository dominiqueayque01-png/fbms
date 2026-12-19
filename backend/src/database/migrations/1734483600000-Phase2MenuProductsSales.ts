import { MigrationInterface, QueryRunner } from 'typeorm';

export class Phase2MenuProductsSales1734483600000 implements MigrationInterface {
  name = 'Phase2MenuProductsSales1734483600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "menu_categories" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "business_unit_id" uuid NOT NULL,
        "name" varchar(80) NOT NULL,
        "sort_order" integer NOT NULL DEFAULT 1,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_menu_categories" PRIMARY KEY ("id"),
        CONSTRAINT "uq_menu_categories_bu_name" UNIQUE ("business_unit_id", "name"),
        CONSTRAINT "fk_menu_categories_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "menu_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "business_unit_id" uuid NOT NULL,
        "category_id" uuid NOT NULL,
        "name" varchar(120) NOT NULL,
        "availability_period" varchar(30) NOT NULL DEFAULT 'ALL_DAY',
        "description" text,
        "notes" text,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_menu_items" PRIMARY KEY ("id"),
        CONSTRAINT "fk_menu_items_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_menu_items_category" FOREIGN KEY ("category_id") REFERENCES "menu_categories"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "menu_item_servings" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "menu_item_id" uuid NOT NULL,
        "serving_name" varchar(80) NOT NULL,
        "current_price" numeric(12,2) NOT NULL,
        "sort_order" integer NOT NULL DEFAULT 1,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_menu_item_servings" PRIMARY KEY ("id"),
        CONSTRAINT "uq_menu_item_servings_item_name" UNIQUE ("menu_item_id", "serving_name"),
        CONSTRAINT "chk_menu_item_servings_price_nonneg" CHECK ("current_price" >= 0),
        CONSTRAINT "fk_menu_item_servings_item" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "menu_serving_price_history" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "menu_item_serving_id" uuid NOT NULL,
        "price" numeric(12,2) NOT NULL,
        "effective_from" timestamptz NOT NULL DEFAULT now(),
        "changed_by_user_id" uuid,
        "reason" text,
        CONSTRAINT "pk_menu_serving_price_history" PRIMARY KEY ("id"),
        CONSTRAINT "fk_msph_serving" FOREIGN KEY ("menu_item_serving_id") REFERENCES "menu_item_servings"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_msph_user" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "units_of_measure" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "code" varchar(30) NOT NULL,
        "name" varchar(60) NOT NULL,
        CONSTRAINT "pk_units_of_measure" PRIMARY KEY ("id"),
        CONSTRAINT "uq_units_of_measure_code" UNIQUE ("code")
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "inventory_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "business_unit_id" uuid NOT NULL,
        "item_kind" varchar(30) NOT NULL DEFAULT 'MERCHANDISE',
        "name" varchar(140) NOT NULL,
        "category" varchar(80),
        "base_unit_id" uuid NOT NULL,
        "purchase_unit_id" uuid NOT NULL,
        "conversion_factor" numeric(12,4) NOT NULL DEFAULT 1.0000,
        "purchase_cost" numeric(12,2) NOT NULL DEFAULT 0.00,
        "selling_price" numeric(12,2) NOT NULL DEFAULT 0.00,
        "reorder_level" numeric(12,4) NOT NULL DEFAULT 0.0000,
        "expiry_date" date,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_inventory_items" PRIMARY KEY ("id"),
        CONSTRAINT "chk_inventory_items_conversion_pos" CHECK ("conversion_factor" > 0),
        CONSTRAINT "fk_inventory_items_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_inventory_items_base_unit" FOREIGN KEY ("base_unit_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_inventory_items_purchase_unit" FOREIGN KEY ("purchase_unit_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "inventory_movements" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "business_unit_id" uuid NOT NULL,
        "inventory_item_id" uuid NOT NULL,
        "movement_type" varchar(40) NOT NULL,
        "quantity_delta_base" numeric(12,4) NOT NULL,
        "unit_cost_basis" numeric(12,4),
        "source_type" varchar(40),
        "source_id" uuid,
        "notes" text,
        "created_by_user_id" uuid,
        "occurred_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_inventory_movements" PRIMARY KEY ("id"),
        CONSTRAINT "fk_inventory_movements_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_inventory_movements_item" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_inventory_movements_user" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_inventory_movements_item" ON "inventory_movements" ("inventory_item_id", "occurred_at");`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_inventory_movements_bu" ON "inventory_movements" ("business_unit_id", "occurred_at");`,
    );

    await queryRunner.query(`
      CREATE TABLE "payment_methods" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "code" varchar(40) NOT NULL,
        "name" varchar(80) NOT NULL,
        "is_cash_equivalent" boolean NOT NULL DEFAULT true,
        "is_active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "pk_payment_methods" PRIMARY KEY ("id"),
        CONSTRAINT "uq_payment_methods_code" UNIQUE ("code")
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "sales" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "business_unit_id" uuid NOT NULL,
        "operating_period_id" uuid,
        "business_date" date NOT NULL,
        "customer_reference" varchar(120),
        "total_amount" numeric(12,2) NOT NULL,
        "payment_status" varchar(24) NOT NULL DEFAULT 'UNPAID',
        "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
        "void_reason" text,
        "notes" text,
        "recorded_by_user_id" uuid NOT NULL,
        "on_behalf_of_staff_id" uuid,
        "voided_by_user_id" uuid,
        "voided_at" timestamptz,
        "sold_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_sales" PRIMARY KEY ("id"),
        CONSTRAINT "chk_sales_total_nonneg" CHECK ("total_amount" >= 0),
        CONSTRAINT "fk_sales_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_sales_period" FOREIGN KEY ("operating_period_id") REFERENCES "operating_periods"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_sales_recorded_by" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_sales_on_behalf" FOREIGN KEY ("on_behalf_of_staff_id") REFERENCES "staff_assignments"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_sales_voided_by" FOREIGN KEY ("voided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_sales_bu_date" ON "sales" ("business_unit_id", "business_date");`,
    );

    await queryRunner.query(`
      CREATE TABLE "sale_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "sale_id" uuid NOT NULL,
        "menu_item_serving_id" uuid,
        "inventory_item_id" uuid,
        "item_name_snapshot" varchar(140) NOT NULL,
        "serving_name_snapshot" varchar(80),
        "unit_price_snapshot" numeric(12,2) NOT NULL,
        "quantity" numeric(12,3) NOT NULL,
        "line_total" numeric(12,2) NOT NULL,
        CONSTRAINT "pk_sale_items" PRIMARY KEY ("id"),
        CONSTRAINT "chk_sale_items_qty_pos" CHECK ("quantity" > 0),
        CONSTRAINT "fk_sale_items_sale" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_sale_items_serving" FOREIGN KEY ("menu_item_serving_id") REFERENCES "menu_item_servings"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_sale_items_inv" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE SET NULL
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "payments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "sale_id" uuid NOT NULL,
        "payment_method_id" uuid,
        "amount" numeric(12,2) NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'POSTED',
        "notes" text,
        "recorded_by_user_id" uuid NOT NULL,
        "paid_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_payments" PRIMARY KEY ("id"),
        CONSTRAINT "chk_payments_amount_pos" CHECK ("amount" > 0),
        CONSTRAINT "fk_payments_sale" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_payments_method" FOREIGN KEY ("payment_method_id") REFERENCES "payment_methods"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_payments_user" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "daily_sales_summaries" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "business_unit_id" uuid NOT NULL,
        "business_date" date NOT NULL,
        "reconciliation_mode" varchar(30) NOT NULL DEFAULT 'SUMMARY_ONLY_DAY',
        "total_sales_amount" numeric(12,2) NOT NULL,
        "total_collections_amount" numeric(12,2) NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
        "notes" text,
        "recorded_by_user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_daily_sales_summaries" PRIMARY KEY ("id"),
        CONSTRAINT "chk_dss_sales_nonneg" CHECK ("total_sales_amount" >= 0),
        CONSTRAINT "chk_dss_collections_nonneg" CHECK ("total_collections_amount" >= 0),
        CONSTRAINT "fk_dss_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_dss_user" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_daily_sales_summaries_bu_date" ON "daily_sales_summaries" ("business_unit_id", "business_date");`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "daily_sales_summaries";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "payments";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sale_items";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sales";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "payment_methods";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "inventory_movements";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "inventory_items";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "units_of_measure";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "menu_serving_price_history";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "menu_item_servings";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "menu_items";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "menu_categories";`);
  }
}
