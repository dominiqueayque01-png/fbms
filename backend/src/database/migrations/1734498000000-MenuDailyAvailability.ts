import { MigrationInterface, QueryRunner } from 'typeorm';

export class MenuDailyAvailability1734498000000 implements MigrationInterface {
  name = 'MenuDailyAvailability1734498000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "menu_items"
      ADD COLUMN "available_for_date" date;
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_menu_items_available_date" ON "menu_items" ("business_unit_id", "available_for_date");`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_menu_items_available_date";`);
    await queryRunner.query(`ALTER TABLE "menu_items" DROP COLUMN IF EXISTS "available_for_date";`);
  }
}
