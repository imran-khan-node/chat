import http from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { env } from '../config/env';
import { SOCKET_EVENTS } from '../constants/socket-events.constants';
import { UnauthorizedError } from '../infrastructure/errors/app-error';
import { logger } from '../infrastructure/logger/logger';
import { JwtProvider } from '../infrastructure/security/JwtProvider';

let io: SocketIOServer | null = null;

function extractToken(socket: Socket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.startsWith('Bearer ') ? authToken.slice(7).trim() : authToken.trim();
  }

  const headerAuth = socket.handshake.headers?.authorization;
  if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
    return headerAuth.slice(7).trim();
  }

  return null;
}

/**
 * Returns the initialized Socket.IO server instance for emitting events from controllers.
 */
export function getIO(): SocketIOServer | null {
  return io;
}

/**
 * Initializes and connects Socket.IO on the shared HTTP server with JWT handshake authentication.
 */
export function initSocket(httpServer: http.Server): SocketIOServer {
  const jwtProvider = new JwtProvider();

  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token = extractToken(socket);
      if (!token) {
        throw new UnauthorizedError('Socket authentication token is missing', 'TOKEN_MISSING');
      }

      const payload = jwtProvider.verifyAccessToken(token);
      socket.data.userId = payload.sub;
      socket.data.role = payload.role;
      next();
    } catch (error) {
      next(error instanceof Error ? error : new UnauthorizedError('Socket authentication failed'));
    }
  });

  io.on(SOCKET_EVENTS.CONNECTION, async (socket) => {
    const userId = socket.data.userId as number;
    await socket.join(`user:${userId}`);

    logger.info('Socket client connected', { userId, socketId: socket.id });

    socket.on(SOCKET_EVENTS.CONVERSATION_JOIN, async (conversationId: number) => {
      if (typeof conversationId === 'number' && conversationId > 0) {
        await socket.join(`conversation:${conversationId}`);
      }
    });

    socket.on(SOCKET_EVENTS.CONVERSATION_LEAVE, async (conversationId: number) => {
      if (typeof conversationId === 'number' && conversationId > 0) {
        await socket.leave(`conversation:${conversationId}`);
      }
    });

    socket.on(SOCKET_EVENTS.DISCONNECT, (reason) => {
      logger.info('Socket client disconnected', { userId, socketId: socket.id, reason });
    });
  });

  return io;
}
