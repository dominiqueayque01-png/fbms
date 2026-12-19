import { MigrationInterface, QueryRunner } from 'typeorm';

export class GroceryListItems1734505200000 implements MigrationInterface {
  name = 'GroceryListItems1734505200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "grocery_list_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" character varying(160) NOT NULL,
        "budget_amount" numeric(12,2) NOT NULL DEFAULT 0,
        "is_bought" boolean NOT NULL DEFAULT false,
        "notes" character varying(255),
        "created_by_user_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_grocery_list_items" PRIMARY KEY ("id"),
        CONSTRAINT "FK_grocery_list_items_created_by" FOREIGN KEY ("created_by_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_grocery_list_items_is_bought_created_at"
      ON "grocery_list_items" ("is_bought", "created_at");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_grocery_list_items_is_bought_created_at";`);
    await queryRunner.query(`DROP TABLE "grocery_list_items";`);
  }
}
