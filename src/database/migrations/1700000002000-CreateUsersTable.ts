import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

export class CreateUsersTable1700000002000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'users',
        columns: [
          {
            name: 'id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'role_id',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'full_name',
            type: 'varchar',
            length: '120',
            isNullable: false,
          },
          {
            name: 'email',
            type: 'varchar',
            length: '191',
            isNullable: false,
          },
          {
            name: 'password_hash',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'avatar_url',
            type: 'varchar',
            length: '500',
            isNullable: true,
          },
          {
            name: 'is_active',
            type: 'boolean',
            default: true,
          },
          {
            name: 'token_version',
            type: 'int',
            unsigned: true,
            default: 0,
          },
          {
            name: 'last_seen_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'created_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            onUpdate: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'deleted_at',
            type: 'timestamp',
            isNullable: true,
          },
        ],
      }),
      true
    );

    await queryRunner.createIndices('users', [
      new TableIndex({
        name: 'uq_users_email',
        columnNames: ['email'],
        isUnique: true,
      }),
      new TableIndex({
        name: 'idx_users_role_id',
        columnNames: ['role_id'],
      }),
      new TableIndex({
        name: 'idx_users_active_deleted',
        columnNames: ['is_active', 'deleted_at'],
      }),
    ]);

    await queryRunner.createForeignKey(
      'users',
      new TableForeignKey({
        name: 'fk_users_role_id',
        columnNames: ['role_id'],
        referencedTableName: 'roles',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('users');
    if (table) {
      const fk = table.foreignKeys.find((item) => item.name === 'fk_users_role_id');
      if (fk) await queryRunner.dropForeignKey('users', fk);
    }
    await queryRunner.dropIndex('users', 'idx_users_active_deleted');
    await queryRunner.dropIndex('users', 'idx_users_role_id');
    await queryRunner.dropIndex('users', 'uq_users_email');
    await queryRunner.dropTable('users', true);
  }
}
