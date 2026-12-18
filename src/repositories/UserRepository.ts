import { Service } from 'typedi';
import { EntityManager } from 'typeorm';
import { SystemRole } from '../constants/roles.constants';
import { User } from '../models/User';
import { PaginatedResult } from '../types/common.types';
import { BaseRepository } from './BaseRepository';

export interface CreateUserParams {
  roleId: number;
  fullName: string;
  email: string;
  passwordHash: string;
  avatarUrl?: string | null;
  isActive?: boolean;
}

export interface UpdateUserParams {
  roleId?: number;
  fullName?: string;
  email?: string;
  passwordHash?: string;
  avatarUrl?: string | null;
  imageName?: string | null;
  imagePath?: string | null;
  isActive?: boolean;
}

export interface UserFilterParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: SystemRole;
  isActive?: boolean;
}

@Service()
export class UserRepository extends BaseRepository<User> {
  constructor() {
    super(User);
  }

  async createUser(data: CreateUserParams, manager?: EntityManager): Promise<User> {
    try {
      const repo = this.getRepository(manager);
      const user = repo.create({
        roleId: data.roleId,
        fullName: data.fullName,
        email: data.email.toLowerCase(),
        passwordHash: data.passwordHash,
        avatarUrl: data.avatarUrl ?? null,
        isActive: data.isActive ?? true,
      });
      const saved = await repo.save(user);
      const loaded = await this.findById(saved.id, manager);
      return loaded ?? saved;
    } catch (error) {
      if (this.isDuplicateEntryError(error)) {
        throw error;
      }
      this.handleDatabaseError(error, 'UserRepository.createUser');
    }
  }

  async findById(id: number, manager?: EntityManager): Promise<User | null> {
    try {
      return await this.getRepository(manager).findOne({
        where: { id },
        relations: { role: true },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'UserRepository.findById');
    }
  }

  async findByIds(ids: number[], manager?: EntityManager): Promise<User[]> {
    if (ids.length === 0) {
      return [];
    }
    try {
      return await this.getRepository(manager)
        .createQueryBuilder('user')
        .leftJoinAndSelect('user.role', 'role')
        .where('user.id IN (:...ids)', { ids })
        .getMany();
    } catch (error) {
      this.handleDatabaseError(error, 'UserRepository.findByIds');
    }
  }

  async findByEmail(
    email: string,
    includePasswordHash = false,
    manager?: EntityManager
  ): Promise<User | null> {
    try {
      const qb = this.getRepository(manager)
        .createQueryBuilder('user')
        .leftJoinAndSelect('user.role', 'role')
        .where('LOWER(user.email) = LOWER(:email)', { email });

      if (includePasswordHash) {
        qb.addSelect('user.passwordHash');
      }

      return await qb.getOne();
    } catch (error) {
      this.handleDatabaseError(error, 'UserRepository.findByEmail');
    }
  }

  async findAllPaginated(
    filters: UserFilterParams,
    manager?: EntityManager
  ): Promise<PaginatedResult<User>> {
    try {
      const { page, limit, offset } = this.normalizePagination(filters.page, filters.limit);

      const qb = this.getRepository(manager)
        .createQueryBuilder('user')
        .leftJoinAndSelect('user.role', 'role');

      if (filters.role) {
        qb.andWhere('role.name = :roleName', { roleName: filters.role });
      }

      if (typeof filters.isActive === 'boolean') {
        qb.andWhere('user.isActive = :isActive', { isActive: filters.isActive });
      }

      if (filters.search && filters.search.trim().length > 0) {
        const pattern = `%${filters.search.trim().toLowerCase()}%`;
        qb.andWhere(
          '(LOWER(user.fullName) LIKE :pattern OR LOWER(user.email) LIKE :pattern)',
          { pattern }
        );
      }

      qb.orderBy('user.createdAt', 'DESC').skip(offset).take(limit);

      const [items, totalItems] = await qb.getManyAndCount();
      return {
        items,
        meta: this.buildPaginationMeta(page, limit, totalItems),
      };
    } catch (error) {
      this.handleDatabaseError(error, 'UserRepository.findAllPaginated');
    }
  }

  async updateUser(
    id: number,
    data: UpdateUserParams,
    manager?: EntityManager
  ): Promise<User | null> {
    try {
      const repo = this.getRepository(manager);
      const patch: Partial<User> = {};

      if (data.roleId !== undefined) patch.roleId = data.roleId;
      if (data.fullName !== undefined) patch.fullName = data.fullName;
      if (data.email !== undefined) patch.email = data.email.toLowerCase();
      if (data.passwordHash !== undefined) patch.passwordHash = data.passwordHash;
      if (data.avatarUrl !== undefined) patch.avatarUrl = data.avatarUrl;
      if (data.imageName !== undefined) patch.imageName = data.imageName;
      if (data.imagePath !== undefined) patch.imagePath = data.imagePath;
      if (data.isActive !== undefined) patch.isActive = data.isActive;

      if (Object.keys(patch).length > 0) {
        await repo.update({ id }, patch);
      }

      return await this.findById(id, manager);
    } catch (error) {
      if (this.isDuplicateEntryError(error)) {
        throw error;
      }
      this.handleDatabaseError(error, 'UserRepository.updateUser');
    }
  }

  async deactivateUser(id: number, manager?: EntityManager): Promise<void> {
    try {
      await this.getRepository(manager)
        .createQueryBuilder()
        .update(User)
        .set({
          isActive: false,
          tokenVersion: () => 'token_version + 1',
        })
        .where('id = :id', { id })
        .execute();
    } catch (error) {
      this.handleDatabaseError(error, 'UserRepository.deactivateUser');
    }
  }

  async incrementTokenVersion(id: number, manager?: EntityManager): Promise<void> {
    try {
      await this.getRepository(manager)
        .createQueryBuilder()
        .update(User)
        .set({
          tokenVersion: () => 'token_version + 1',
        })
        .where('id = :id', { id })
        .execute();
    } catch (error) {
      this.handleDatabaseError(error, 'UserRepository.incrementTokenVersion');
    }
  }

  async updateLastSeen(id: number, lastSeenAt: Date, manager?: EntityManager): Promise<void> {
    try {
      await this.getRepository(manager).update({ id }, { lastSeenAt });
    } catch (error) {
      this.handleDatabaseError(error, 'UserRepository.updateLastSeen');
    }
  }
}
