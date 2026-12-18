import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

export class CreateConversationMembersTable1700000004000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'conversation_members',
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
            name: 'user_id',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'member_role',
            type: 'enum',
            enum: ['OWNER', 'ADMIN', 'MEMBER'],
            default: "'MEMBER'",
          },
          {
            name: 'status',
            type: 'enum',
            enum: ['ACTIVE', 'REMOVED', 'LEFT'],
            default: "'ACTIVE'",
          },
          {
            name: 'added_by',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'removed_by',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'joined_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'left_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'last_read_message_id',
            type: 'int',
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

    await queryRunner.createIndices('conversation_members', [
      new TableIndex({
        name: 'uq_conversation_members_pair',
        columnNames: ['conversation_id', 'user_id'],
        isUnique: true,
      }),
      new TableIndex({
        name: 'idx_conversation_members_user_status',
        columnNames: ['user_id', 'status', 'conversation_id'],
      }),
    ]);

    await queryRunner.createForeignKeys('conversation_members', [
      new TableForeignKey({
        name: 'fk_cm_conversation_id',
        columnNames: ['conversation_id'],
        referencedTableName: 'conversations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      }),
      new TableForeignKey({
        name: 'fk_cm_user_id',
        columnNames: ['user_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      }),
      new TableForeignKey({
        name: 'fk_cm_added_by',
        columnNames: ['added_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      }),
      new TableForeignKey({
        name: 'fk_cm_removed_by',
        columnNames: ['removed_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('conversation_members');
    if (table) {
      for (const fkName of [
        'fk_cm_removed_by',
        'fk_cm_added_by',
        'fk_cm_user_id',
        'fk_cm_conversation_id',
      ]) {
        const fk = table.foreignKeys.find((item) => item.name === fkName);
        if (fk) await queryRunner.dropForeignKey('conversation_members', fk);
      }
    }
    await queryRunner.dropIndex('conversation_members', 'idx_conversation_members_user_status');
    await queryRunner.dropIndex('conversation_members', 'uq_conversation_members_pair');
    await queryRunner.dropTable('conversation_members', true);
  }
}
