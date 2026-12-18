import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

export class CreateMessageAttachmentsTable1700000006000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'message_attachments',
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
            name: 'message_id',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'uploaded_by',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'original_name',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'stored_name',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'storage_provider',
            type: 'enum',
            enum: ['LOCAL', 'S3'],
            default: "'LOCAL'",
          },
          {
            name: 'storage_key',
            type: 'varchar',
            length: '500',
            isNullable: false,
          },
          {
            name: 'mime_type',
            type: 'varchar',
            length: '150',
            isNullable: false,
          },
          {
            name: 'file_extension',
            type: 'varchar',
            length: '20',
            isNullable: false,
          },
          {
            name: 'file_size',
            type: 'bigint',
            unsigned: true,
            isNullable: false,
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

    await queryRunner.createIndices('message_attachments', [
      new TableIndex({
        name: 'idx_attachments_message_id',
        columnNames: ['message_id'],
      }),
      new TableIndex({
        name: 'idx_attachments_conv_uploader',
        columnNames: ['conversation_id', 'uploaded_by'],
      }),
    ]);

    await queryRunner.createForeignKeys('message_attachments', [
      new TableForeignKey({
        name: 'fk_attachments_conversation_id',
        columnNames: ['conversation_id'],
        referencedTableName: 'conversations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      }),
      new TableForeignKey({
        name: 'fk_attachments_message_id',
        columnNames: ['message_id'],
        referencedTableName: 'messages',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      }),
      new TableForeignKey({
        name: 'fk_attachments_uploaded_by',
        columnNames: ['uploaded_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('message_attachments');
    if (table) {
      for (const fkName of [
        'fk_attachments_uploaded_by',
        'fk_attachments_message_id',
        'fk_attachments_conversation_id',
      ]) {
        const fk = table.foreignKeys.find((item) => item.name === fkName);
        if (fk) await queryRunner.dropForeignKey('message_attachments', fk);
      }
    }
    await queryRunner.dropIndex('message_attachments', 'idx_attachments_conv_uploader');
    await queryRunner.dropIndex('message_attachments', 'idx_attachments_message_id');
    await queryRunner.dropTable('message_attachments', true);
  }
}
