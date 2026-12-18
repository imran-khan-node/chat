import { Service } from 'typedi';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import { UnauthorizedError } from '../errors/app-error';
import { JwtPayload } from '../../types/authTypes';

@Service()
export class JwtProvider {
  public signAccessToken(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
    const options: SignOptions = {
      expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    };
    return jwt.sign(payload, env.JWT_SECRET, options);
  }

  public verifyAccessToken(token: string): JwtPayload {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET);
      if (typeof decoded === 'string' || !decoded || typeof decoded.sub !== 'number') {
        throw new UnauthorizedError('Invalid access token payload', 'INVALID_TOKEN');
      }
      return decoded as unknown as JwtPayload;
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError('Invalid or expired access token', 'INVALID_TOKEN');
    }
  }
}
