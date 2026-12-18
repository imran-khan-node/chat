import 'reflect-metadata';
import { env } from '../config/env';
import { SystemRole } from '../constants/roles.constants';
import { logger } from '../infrastructure/logger/logger';
import { PasswordHasher } from '../infrastructure/security/PasswordHasher';
import { RoleRepository } from '../repositories/RoleRepository';
import { UserRepository } from '../repositories/UserRepository';
import { closeDatabase, initializeDatabase } from './data-source';

async function seedAdmin(): Promise<void> {
  await initializeDatabase();

  try {
    const email = process.env.SEED_ADMIN_EMAIL?.trim() || 'admin@chat.local';
    const password = process.env.SEED_ADMIN_PASSWORD || (env.NODE_ENV !== 'production' ? 'Admin@12345' : '');
    const fullName = process.env.SEED_ADMIN_NAME?.trim() || 'System Administrator';

    if (!password || password.length < 8) {
      throw new Error(
        'SEED_ADMIN_PASSWORD must be set (min 8 chars) when seeding in production.'
      );
    }

    const roleRepository = new RoleRepository();
    const userRepository = new UserRepository();
    const passwordHasher = new PasswordHasher();

    const adminRole = await roleRepository.findByName(SystemRole.ADMIN);
    if (!adminRole) {
      throw new Error('ADMIN role not found. Run database migrations first (npm run migrate:up).');
    }

    const existing = await userRepository.findByEmail(email);
    if (existing) {
      logger.info(`Admin user already exists (${email}). Skipping seed.`);
      return;
    }

    const passwordHash = await passwordHasher.hash(password);
    const created = await userRepository.createUser({
      roleId: adminRole.id,
      fullName,
      email,
      passwordHash,
      isActive: true,
    });

    logger.info(`Seeded initial ADMIN user: id=${created.id}, email=${created.email}`);
  } finally {
    await closeDatabase();
  }
}

seedAdmin().catch((error) => {
  logger.error('Admin seed failed', { error });
  process.exit(1);
});
