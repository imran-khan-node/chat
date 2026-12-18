/**
 * Centralized Socket.IO event names for Version 1 (one-on-one real-time chat).
 */
export const SOCKET_EVENTS = {
  CONNECTION: 'connection',
  DISCONNECT: 'disconnect',
  ERROR: 'error',

  USER_ONLINE: 'user:online',
  USER_OFFLINE: 'user:offline',

  CONVERSATION_JOIN: 'conversation:join',
  CONVERSATION_LEAVE: 'conversation:leave',
  CONVERSATION_CREATED: 'conversation:created',

  MESSAGE_SEND: 'message:send',
  MESSAGE_NEW: 'message:new',
  MESSAGE_UPDATED: 'message:updated',
  MESSAGE_DELETED: 'message:deleted',
  MESSAGE_DELIVERED: 'message:delivered',
  MESSAGE_READ: 'message:read',
  MESSAGE_STATUS_UPDATED: 'message:status_updated',

  TYPING_START: 'typing:start',
  TYPING_STOP: 'typing:stop',
} as const;
