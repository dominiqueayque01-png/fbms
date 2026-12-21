import { MigrationInterface, QueryRunner } from 'typeorm';

export class MenuItemImage1734516000000 implements MigrationInterface {
  name = 'MenuItemImage1734516000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "menu_items"
      ADD COLUMN "image_url" text;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "menu_items"
      DROP COLUMN "image_url";
    `);
  }
}
