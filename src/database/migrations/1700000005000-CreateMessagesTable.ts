import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

export class CreateMessagesTable1700000005000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'messages',
        columns: [
          {
            name: 'id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'conversation_id',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'sender_id',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'content',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'message_type',
            type: 'enum',
            enum: ['TEXT', 'ATTACHMENT', 'MIXED', 'SYSTEM'],
            default: "'TEXT'",
          },
          {
            name: 'is_edited',
            type: 'boolean',
            default: false,
          },
          {
            name: 'edited_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'deleted_by',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'deleted_at',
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
        ],
      }),
      true
    );

    await queryRunner.createIndices('messages', [
      new TableIndex({
        name: 'idx_messages_conv_created',
        columnNames: ['conversation_id', 'created_at', 'id'],
      }),
      new TableIndex({
        name: 'idx_messages_sender_id',
        columnNames: ['sender_id'],
      }),
    ]);

    await queryRunner.createForeignKeys('messages', [
      new TableForeignKey({
        name: 'fk_messages_conversation_id',
        columnNames: ['conversation_id'],
        referencedTableName: 'conversations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      }),
      new TableForeignKey({
        name: 'fk_messages_sender_id',
        columnNames: ['sender_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      }),
      new TableForeignKey({
        name: 'fk_messages_deleted_by',
        columnNames: ['deleted_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('messages');
    if (table) {
      for (const fkName of [
        'fk_messages_deleted_by',
        'fk_messages_sender_id',
        'fk_messages_conversation_id',
      ]) {
        const fk = table.foreignKeys.find((item) => item.name === fkName);
        if (fk) await queryRunner.dropForeignKey('messages', fk);
      }
    }
    await queryRunner.dropIndex('messages', 'idx_messages_sender_id');
    await queryRunner.dropIndex('messages', 'idx_messages_conv_created');
    await queryRunner.dropTable('messages', true);
  }
}
