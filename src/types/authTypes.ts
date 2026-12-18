import { SystemRole } from '../constants/roles.constants';

export interface JwtPayload {
  sub: number;
  role: SystemRole;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  id: number;
  role: SystemRole;
  email: string;
  fullName: string;
  isActive: boolean;
  tokenVersion: number;
}

