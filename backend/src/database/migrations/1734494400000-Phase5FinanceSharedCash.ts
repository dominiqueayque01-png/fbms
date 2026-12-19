import { MigrationInterface, QueryRunner } from 'typeorm';

export class Phase5FinanceSharedCash1734494400000 implements MigrationInterface {
  name = 'Phase5FinanceSharedCash1734494400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "expenses" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "allocation_scope" varchar(20) NOT NULL DEFAULT 'BUSINESS_UNIT',
        "business_unit_id" uuid,
        "expense_date" date NOT NULL,
        "category" varchar(80) NOT NULL,
        "description" text NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "payment_status" varchar(20) NOT NULL DEFAULT 'PAID',
        "payment_date" date,
        "payment_method_id" uuid,
        "notes" text,
        "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
        "recorded_by_user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_expenses" PRIMARY KEY ("id"),
        CONSTRAINT "chk_expenses_scope_bu" CHECK (
          ("allocation_scope" = 'BUSINESS_UNIT' AND "business_unit_id" IS NOT NULL)
          OR ("allocation_scope" = 'SHARED' AND "business_unit_id" IS NULL)
        ),
        CONSTRAINT "chk_expenses_amount_pos" CHECK ("amount" > 0),
        CONSTRAINT "fk_expenses_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_expenses_method" FOREIGN KEY ("payment_method_id") REFERENCES "payment_methods"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_expenses_user" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(`CREATE INDEX "idx_expenses_date" ON "expenses" ("expense_date");`);

    await queryRunner.query(`
      CREATE TABLE "bills" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "allocation_scope" varchar(20) NOT NULL DEFAULT 'SHARED',
        "business_unit_id" uuid,
        "bill_name" varchar(120) NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "due_date" date,
        "payment_date" date,
        "status" varchar(20) NOT NULL DEFAULT 'UNPAID',
        "notes" text,
        "recorded_by_user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_bills" PRIMARY KEY ("id"),
        CONSTRAINT "chk_bills_scope_bu" CHECK (
          ("allocation_scope" = 'BUSINESS_UNIT' AND "business_unit_id" IS NOT NULL)
          OR ("allocation_scope" = 'SHARED' AND "business_unit_id" IS NULL)
        ),
        CONSTRAINT "chk_bills_amount_pos" CHECK ("amount" > 0),
        CONSTRAINT "fk_bills_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_bills_user" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "cash_transactions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "cash_account_id" uuid NOT NULL,
        "allocation_scope" varchar(20) NOT NULL DEFAULT 'SHARED',
        "business_unit_id" uuid,
        "direction" varchar(8) NOT NULL,
        "category" varchar(40) NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "source_type" varchar(40),
        "source_id" uuid,
        "status" varchar(20) NOT NULL DEFAULT 'POSTED',
        "notes" text,
        "recorded_by_user_id" uuid NOT NULL,
        "occurred_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_cash_transactions" PRIMARY KEY ("id"),
        CONSTRAINT "chk_ct_scope_bu" CHECK (
          ("allocation_scope" = 'BUSINESS_UNIT' AND "business_unit_id" IS NOT NULL)
          OR ("allocation_scope" = 'SHARED' AND "business_unit_id" IS NULL)
        ),
        CONSTRAINT "chk_ct_amount_pos" CHECK ("amount" > 0),
        CONSTRAINT "fk_ct_account" FOREIGN KEY ("cash_account_id") REFERENCES "cash_accounts"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_ct_bu" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_ct_user" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_cash_transactions_account_date" ON "cash_transactions" ("cash_account_id", "occurred_at");`,
    );

    await queryRunner.query(`
      CREATE TABLE "daily_cash_closings" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "cash_account_id" uuid NOT NULL,
        "closing_date" date NOT NULL,
        "opening_working_capital" numeric(12,2) NOT NULL,
        "expected_cash_balance" numeric(12,2) NOT NULL,
        "counted_cash_balance" numeric(12,2) NOT NULL,
        "discrepancy_amount" numeric(12,2) NOT NULL,
        "discrepancy_explanation" text,
        "savings_allocated" numeric(12,2) NOT NULL DEFAULT 0.00,
        "grocery_allocated" numeric(12,2) NOT NULL DEFAULT 0.00,
        "bills_allocated" numeric(12,2) NOT NULL DEFAULT 0.00,
        "closing_working_capital" numeric(12,2) NOT NULL,
        "closed_by_user_id" uuid NOT NULL,
        "closed_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_daily_cash_closings" PRIMARY KEY ("id"),
        CONSTRAINT "uq_daily_cash_closings_date" UNIQUE ("closing_date"),
        CONSTRAINT "fk_dcc_account" FOREIGN KEY ("cash_account_id") REFERENCES "cash_accounts"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_dcc_user" FOREIGN KEY ("closed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "fund_allocations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "daily_cash_closing_id" uuid NOT NULL,
        "fund_type" varchar(30) NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "is_physical_outflow" boolean NOT NULL DEFAULT false,
        "notes" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_fund_allocations" PRIMARY KEY ("id"),
        CONSTRAINT "chk_fa_amount_nonneg" CHECK ("amount" >= 0),
        CONSTRAINT "fk_fa_closing" FOREIGN KEY ("daily_cash_closing_id") REFERENCES "daily_cash_closings"("id") ON DELETE CASCADE
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "fund_allocations";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "daily_cash_closings";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "cash_transactions";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "bills";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "expenses";`);
  }
}
