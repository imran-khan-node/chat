import { Service } from 'typedi';
import { SystemRole } from '../constants/roles.constants';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../infrastructure/errors/app-error';
import { getUserProfileCacheKey, RedisClient } from '../infrastructure/cache/RedisClient';
import { PasswordHasher } from '../infrastructure/security/PasswordHasher';
import { PublicUser } from '../models/User';
import { RoleRepository } from '../repositories/RoleRepository';
import { UserRepository } from '../repositories/UserRepository';
import { PaginatedResult } from '../types/common.types';
import { toPublicUser } from '../utils/userMapper';
import {
  CreateUserRequest,
  ListUsersQueryRequest,
  UpdateUserRequest,
} from '../requests/UserRequest';

@Service()
export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly roleRepository: RoleRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly redisClient: RedisClient
  ) {}

  public async createUser(input: CreateUserRequest): Promise<PublicUser> {
    const existing = await this.userRepository.findByEmail(input.email);
    if (existing) {
      throw new ConflictError('A user with this email already exists', 'EMAIL_ALREADY_EXISTS');
    }

    const role = await this.roleRepository.findByName(input.role);
    if (!role) {
      throw new BadRequestError(`Invalid role: ${input.role}`, 'INVALID_ROLE');
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const created = await this.userRepository.createUser({
      roleId: role.id,
      fullName: input.fullName,
      email: input.email,
      passwordHash,
      avatarUrl: input.avatarUrl ?? null,
    });

    return toPublicUser(created);
  }

  public async getUsers(
    query: ListUsersQueryRequest,
    requesterRole: SystemRole
  ): Promise<PaginatedResult<PublicUser>> {
    const effectiveIsActive = requesterRole === SystemRole.ADMIN ? query.isActive : true;

    const result = await this.userRepository.findAllPaginated({
      page: query.page,
      limit: query.limit,
      search: query.search,
      role: query.role,
      isActive: effectiveIsActive,
    });

    return {
      items: result.items.map(toPublicUser),
      meta: result.meta,
    };
  }

  public async getUserById(userId: number): Promise<PublicUser> {
    const user = await this.userRepository.findById(userId);
    if (!user || user.deletedAt) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }
    return toPublicUser(user);
  }

  public async updateUser(userId: number, input: UpdateUserRequest): Promise<PublicUser> {
    if (
      input.fullName === undefined &&
      input.email === undefined &&
      input.role === undefined &&
      input.avatarUrl === undefined &&
      input.isActive === undefined
    ) {
      throw new BadRequestError('At least one field must be provided for update', 'EMPTY_UPDATE');
    }
    const existing = await this.userRepository.findById(userId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }

    let roleId: number | undefined;
    if (input.role !== undefined) {
      const role = await this.roleRepository.findByName(input.role);
      if (!role) {
        throw new BadRequestError(`Invalid role: ${input.role}`, 'INVALID_ROLE');
      }
      roleId = role.id;
    }

    if (input.email && input.email.toLowerCase() !== existing.email.toLowerCase()) {
      const duplicate = await this.userRepository.findByEmail(input.email);
      if (duplicate && duplicate.id !== userId) {
        throw new ConflictError('A user with this email already exists', 'EMAIL_ALREADY_EXISTS');
      }
    }

    const updated = await this.userRepository.updateUser(userId, {
      roleId,
      fullName: input.fullName,
      email: input.email,
      avatarUrl: input.avatarUrl,
      isActive: input.isActive,
    });

    if (!updated) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }

    await this.redisClient.del(getUserProfileCacheKey(userId));

    return toPublicUser(updated);
  }

  public async deactivateUser(actorId: number, targetUserId: number): Promise<{ id: number; isActive: boolean }> {
    if (actorId === targetUserId) {
      throw new BadRequestError('You cannot deactivate your own account', 'SELF_DEACTIVATION_NOT_ALLOWED');
    }

    const target = await this.userRepository.findById(targetUserId);
    if (!target || target.deletedAt) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }

    await this.userRepository.deactivateUser(targetUserId);
    await this.redisClient.del(getUserProfileCacheKey(targetUserId));

    return {
      id: targetUserId,
      isActive: false,
    };
  }
}
