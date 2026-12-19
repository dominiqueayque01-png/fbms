import { MigrationInterface, QueryRunner } from 'typeorm';

export class GroceryAlwaysFlag1734508800000 implements MigrationInterface {
  name = 'GroceryAlwaysFlag1734508800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "grocery_list_items"
      ADD COLUMN "is_always_in_list" boolean NOT NULL DEFAULT false;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "grocery_list_items"
      DROP COLUMN "is_always_in_list";
    `);
  }
}
