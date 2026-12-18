import { NextFunction, Request, Response } from 'express';
import { ExpressMiddlewareInterface, Middleware } from 'routing-controllers';
import { Service } from 'typedi';
import { env } from '../config/env';
import { UnauthorizedError } from '../infrastructure/errors/app-error';
import { JwtProvider } from '../infrastructure/security/JwtProvider';
import { UserRepository } from '../repositories/UserRepository';

export interface PublicRoute {
  method?: string;
  path: string;
}

const DEFAULT_PUBLIC_ROUTES: PublicRoute[] = [
  { method: 'GET', path: '/health' },
  { method: 'POST', path: `${env.API_PREFIX}/auth/login` },
];

/**
 * Global authentication middleware triggered before routing-controllers actions.
 * Validates JWT tokens for all non-public routes, verifies active user state,
 * and throws UnauthorizedError directly when authentication fails.
 */
@Service()
@Middleware({ type: 'before' })
export class AuthMiddleware implements ExpressMiddlewareInterface {
  private readonly publicRoutes: PublicRoute[] = DEFAULT_PUBLIC_ROUTES;

  constructor(
    private readonly jwtProvider: JwtProvider,
    private readonly userRepository: UserRepository
  ) {}

  public async use(req: Request, _res: Response, next: NextFunction): Promise<void> {
    const rawPath = `${req.baseUrl}${req.path}`;
    const normalizedPath =
      rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;

    const isPublic = this.publicRoutes.some(
      (route) =>
        route.path === normalizedPath &&
        (!route.method || route.method.toUpperCase() === req.method.toUpperCase())
    );

    if (isPublic) {
      next();
      return;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Authentication token is missing', 'TOKEN_MISSING');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedError('Authentication token is missing', 'TOKEN_MISSING');
    }

    const payload = this.jwtProvider.verifyAccessToken(token);
    const user = await this.userRepository.findById(payload.sub);

    if (!user || !user.isActive || user.deletedAt) {
      throw new UnauthorizedError('User account is inactive or unavailable', 'USER_UNAVAILABLE');
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedError('Access token has been revoked', 'TOKEN_REVOKED');
    }

    req.user = {
      id: user.id,
      role: user.role.name,
      email: user.email,
      fullName: user.fullName,
      isActive: user.isActive,
      tokenVersion: user.tokenVersion,
    };

    next();
  }
}
