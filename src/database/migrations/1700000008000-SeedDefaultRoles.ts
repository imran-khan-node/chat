import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeedDefaultRoles1700000008000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO roles (name, description)
       VALUES
         ('ADMIN', 'System administrator with full user, conversation, and group management permissions'),
         ('MANAGER', 'Manager who can create and manage authorized group chats and communicate with all users'),
         ('USER', 'Standard user who can participate in private chats and authorized group chats')
       ON DUPLICATE KEY UPDATE description = VALUES(description)`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM roles WHERE name IN ('ADMIN', 'MANAGER', 'USER')`
    );
  }
}
