import { MigrationInterface, QueryRunner } from 'typeorm';

export class MenuEverydayFlag1734501600000 implements MigrationInterface {
  name = 'MenuEverydayFlag1734501600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "menu_items"
      ADD COLUMN "is_everyday_item" boolean NOT NULL DEFAULT false;
    `);

    // Enable everyday display by default for Palamig and Lumpiang shanghai (editable anytime)
    await queryRunner.query(`
      UPDATE "menu_items"
      SET "is_everyday_item" = true
      WHERE LOWER("name") IN ('palamig', 'lumpiang shanghai');
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "menu_items" DROP COLUMN IF EXISTS "is_everyday_item";`);
  }
}
