/**
 * System-wide RBAC roles stored in the `roles` table.
 */
export enum SystemRole {
  ADMIN = 'ADMIN',
  MANAGER = 'MANAGER',
  USER = 'USER',
}

/**
 * Conversation-level roles for group chat participants.
 */
export enum GroupMemberRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
}

/**
 * Membership lifecycle states tracked in `conversation_members`.
 */
export enum MembershipStatus {
  ACTIVE = 'ACTIVE',
  REMOVED = 'REMOVED',
  LEFT = 'LEFT',
}
