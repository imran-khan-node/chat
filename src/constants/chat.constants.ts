/**
 * Supported conversation categories.
 */
export enum ConversationType {
  PRIVATE = 'PRIVATE',
  GROUP = 'GROUP',
}

/**
 * Message content types persisted in `messages`.
 */
export enum MessageType {
  TEXT = 'TEXT',
  ATTACHMENT = 'ATTACHMENT',
  MIXED = 'MIXED',
  SYSTEM = 'SYSTEM',
}

/**
 * Delivery and read receipt states tracked per recipient.
 */
export enum MessageDeliveryStatus {
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  READ = 'READ',
}

export const PAGINATION_DEFAULTS = {
  PAGE: 1,
  LIMIT: 20,
  MAX_LIMIT: 100,
} as const;
