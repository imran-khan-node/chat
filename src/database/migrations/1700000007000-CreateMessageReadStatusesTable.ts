import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

export class CreateMessageReadStatusesTable1700000007000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'message_read_statuses',
        columns: [
          {
            name: 'id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'message_id',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'user_id',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'status',
            type: 'enum',
            enum: ['SENT', 'DELIVERED', 'READ'],
            default: "'SENT'",
          },
          {
            name: 'delivered_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'read_at',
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

    await queryRunner.createIndices('message_read_statuses', [
      new TableIndex({
        name: 'uq_message_read_status_pair',
        columnNames: ['message_id', 'user_id'],
        isUnique: true,
      }),
      new TableIndex({
        name: 'idx_read_status_user_state',
        columnNames: ['user_id', 'status', 'message_id'],
      }),
    ]);

    await queryRunner.createForeignKeys('message_read_statuses', [
      new TableForeignKey({
        name: 'fk_mrs_message_id',
        columnNames: ['message_id'],
        referencedTableName: 'messages',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      }),
      new TableForeignKey({
        name: 'fk_mrs_user_id',
        columnNames: ['user_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('message_read_statuses');
    if (table) {
      for (const fkName of ['fk_mrs_user_id', 'fk_mrs_message_id']) {
        const fk = table.foreignKeys.find((item) => item.name === fkName);
        if (fk) await queryRunner.dropForeignKey('message_read_statuses', fk);
      }
    }
    await queryRunner.dropIndex('message_read_statuses', 'idx_read_status_user_state');
    await queryRunner.dropIndex('message_read_statuses', 'uq_message_read_status_pair');
    await queryRunner.dropTable('message_read_statuses', true);
  }
}
