import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddProfileImageColumnsToUsersTable1700000009000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns('users', [
      new TableColumn({
        name: 'image_name',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
      new TableColumn({
        name: 'image_path',
        type: 'varchar',
        length: '500',
        isNullable: true,
      }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('users');
    if (table) {
      if (table.findColumnByName('image_path')) {
        await queryRunner.dropColumn('users', 'image_path');
      }
      if (table.findColumnByName('image_name')) {
        await queryRunner.dropColumn('users', 'image_name');
      }
    }
  }
}
