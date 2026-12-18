import { SystemRole } from '../constants/roles.constants';
import { PublicUser, User } from '../models/User';

/**
 * Strips sensitive fields (`passwordHash`, `tokenVersion`, `deletedAt`) from a User entity.
 */
export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    roleId: user.roleId,
    roleName: user.role?.name ?? SystemRole.USER,
    fullName: user.fullName,
    email: user.email,
    avatarUrl: user.avatarUrl ?? null,
    imageName: user.imageName ?? null,
    imagePath: user.imagePath ?? null,
    isActive: user.isActive,
    lastSeenAt: user.lastSeenAt ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
