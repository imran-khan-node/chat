import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

export class CreateConversationsTable1700000003000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'conversations',
        columns: [
          {
            name: 'id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'type',
            type: 'enum',
            enum: ['PRIVATE', 'GROUP'],
            isNullable: false,
          },
          {
            name: 'name',
            type: 'varchar',
            length: '150',
            isNullable: true,
          },
          {
            name: 'description',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'image_url',
            type: 'varchar',
            length: '500',
            isNullable: true,
          },
          {
            name: 'created_by',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'direct_user_low_id',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'direct_user_high_id',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'last_message_at',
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

    await queryRunner.createIndices('conversations', [
      new TableIndex({
        name: 'uq_conversations_private_pair',
        columnNames: ['direct_user_low_id', 'direct_user_high_id'],
        isUnique: true,
      }),
      new TableIndex({
        name: 'idx_conversations_type_last_msg',
        columnNames: ['type', 'last_message_at'],
      }),
      new TableIndex({
        name: 'idx_conversations_created_by',
        columnNames: ['created_by'],
      }),
    ]);

    await queryRunner.createForeignKeys('conversations', [
      new TableForeignKey({
        name: 'fk_conversations_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      }),
      new TableForeignKey({
        name: 'fk_conversations_direct_low',
        columnNames: ['direct_user_low_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      }),
      new TableForeignKey({
        name: 'fk_conversations_direct_high',
        columnNames: ['direct_user_high_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('conversations');
    if (table) {
      for (const fkName of [
        'fk_conversations_direct_high',
        'fk_conversations_direct_low',
        'fk_conversations_created_by',
      ]) {
        const fk = table.foreignKeys.find((item) => item.name === fkName);
        if (fk) await queryRunner.dropForeignKey('conversations', fk);
      }
    }
    await queryRunner.dropIndex('conversations', 'idx_conversations_created_by');
    await queryRunner.dropIndex('conversations', 'idx_conversations_type_last_msg');
    await queryRunner.dropIndex('conversations', 'uq_conversations_private_pair');
    await queryRunner.dropTable('conversations', true);
  }
}
