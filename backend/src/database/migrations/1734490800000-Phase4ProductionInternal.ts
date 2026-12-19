import { MigrationInterface, QueryRunner } from 'typeorm';

export class Phase4ProductionInternal1734490800000 implements MigrationInterface {
  name = 'Phase4ProductionInternal1734490800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "production_batches" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "business_unit_id" uuid NOT NULL,
        "operating_period_id" uuid,
        "menu_item_id" uuid,
        "product_label" varchar(140) NOT NULL,
        "business_date" date NOT NULL,
        "quantity_produced" numeric(12,3) NOT NULL,
        "unit_id" uuid NOT NULL,
        "notes" text,
        "recorded_by_user_id" uuid NOT NULL,
        "produced_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_production_batches" PRIMARY KEY ("id"),
        CONSTRAINT "chk_production_batches_qty_pos" CHECK ("quantity_produced" > 0),
        CONSTRAINT "fk_pb_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_pb_period" FOREIGN KEY ("operating_period_id") REFERENCES "operating_periods"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_pb_menu_item" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_pb_unit" FOREIGN KEY ("unit_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_pb_user" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_production_batches_bu_date" ON "production_batches" ("business_unit_id", "business_date");`,
    );

    await queryRunner.query(`
      CREATE TABLE "production_adjustments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "batch_id" uuid NOT NULL,
        "adjustment_type" varchar(30) NOT NULL,
        "quantity" numeric(12,3) NOT NULL,
        "reason" text,
        "approved_by_user_id" uuid,
        "recorded_by_user_id" uuid NOT NULL,
        "occurred_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_production_adjustments" PRIMARY KEY ("id"),
        CONSTRAINT "chk_pa_qty_pos" CHECK ("quantity" > 0),
        CONSTRAINT "fk_pa_batch" FOREIGN KEY ("batch_id") REFERENCES "production_batches"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_pa_approved_by" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_pa_recorded_by" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "internal_consumptions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "source_business_unit_id" uuid NOT NULL,
        "destination_business_unit_id" uuid,
        "destination_purpose" varchar(32) NOT NULL,
        "accounting_classification" varchar(32) NOT NULL,
        "inventory_item_id" uuid NOT NULL,
        "quantity_base" numeric(12,4) NOT NULL,
        "unit_cost_basis" numeric(12,4) NOT NULL,
        "total_cost" numeric(12,2) NOT NULL,
        "consumption_date" date NOT NULL,
        "responsible_staff_id" uuid,
        "notes" text,
        "recorded_by_user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_internal_consumptions" PRIMARY KEY ("id"),
        CONSTRAINT "chk_ic_qty_pos" CHECK ("quantity_base" > 0),
        CONSTRAINT "fk_ic_source_bu" FOREIGN KEY ("source_business_unit_id") REFERENCES "business_units"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_ic_dest_bu" FOREIGN KEY ("destination_business_unit_id") REFERENCES "business_units"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_ic_item" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_ic_staff" FOREIGN KEY ("responsible_staff_id") REFERENCES "staff_assignments"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_ic_user" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_internal_consumptions_date" ON "internal_consumptions" ("consumption_date");`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "internal_consumptions";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "production_adjustments";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "production_batches";`);
  }
}
