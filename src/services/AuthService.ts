import { Service } from 'typedi';
import { env } from '../config/env';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../infrastructure/errors/app-error';
import { getUserProfileCacheKey, RedisClient } from '../infrastructure/cache/RedisClient';
import { JwtProvider } from '../infrastructure/security/JwtProvider';
import { PasswordHasher } from '../infrastructure/security/PasswordHasher';
import { PublicUser } from '../models/User';
import { UserRepository } from '../repositories/UserRepository';
import { EditProfileRequest, LoginRequest } from '../requests/AuthRequest';
import { toPublicUser } from '../utils/userMapper';
import { ImageService, RetrievedImageResult } from './ImageService';

export interface LoginResult {
  accessToken: string;
  expiresIn: string;
  user: PublicUser;
}

@Service()
export class AuthService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly jwtProvider: JwtProvider,
    private readonly imageService: ImageService,
    private readonly redisClient: RedisClient
  ) {}

  public async login(input: LoginRequest): Promise<LoginResult> {
    const user = await this.userRepository.findByEmail(input.email, true);
    if (!user || !user.passwordHash) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const isPasswordValid = await this.passwordHasher.compare(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (!user.isActive || user.deletedAt) {
      throw new UnauthorizedError('Your account has been deactivated', 'ACCOUNT_DEACTIVATED');
    }

    await this.userRepository.updateLastSeen(user.id, new Date());

    const accessToken = this.jwtProvider.signAccessToken({
      sub: user.id,
      role: user.role.name,
      tokenVersion: user.tokenVersion,
    });

    return {
      accessToken,
      expiresIn: env.JWT_EXPIRES_IN,
      user: toPublicUser(user),
    };
  }

  public async logout(userId: number): Promise<void> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }
    await this.userRepository.incrementTokenVersion(userId);
    await this.redisClient.del(getUserProfileCacheKey(userId));
  }

  public async getCurrentUser(userId: number): Promise<PublicUser> {
    const cacheKey = getUserProfileCacheKey(userId);
    const cachedUser = await this.redisClient.get<PublicUser>(cacheKey);
    if (cachedUser) {
      return cachedUser;
    }

    const user = await this.userRepository.findById(userId);
    if (!user || !user.isActive || user.deletedAt) {
      throw new UnauthorizedError('Authenticated user is unavailable', 'USER_UNAVAILABLE');
    }

    const publicUser = toPublicUser(user);
    await this.redisClient.set(cacheKey, publicUser);
    return publicUser;
  }

  public async editProfile(
    userId: number,
    input: EditProfileRequest,
    file?: Express.Multer.File
  ): Promise<PublicUser> {
    const hasProfileFields =
      input.fullName !== undefined ||
      input.email !== undefined ||
      input.password !== undefined;

    if (!hasProfileFields && !file) {
      throw new BadRequestError(
        'At least one profile field or profile image must be provided',
        'EMPTY_PROFILE_UPDATE'
      );
    }

    const existing = await this.userRepository.findById(userId);
    if (!existing || !existing.isActive || existing.deletedAt) {
      throw new UnauthorizedError('Authenticated user is unavailable', 'USER_UNAVAILABLE');
    }

    let uploadedImagePath: string | undefined;

    try {
      if (input.email && input.email.toLowerCase() !== existing.email.toLowerCase()) {
        const duplicate = await this.userRepository.findByEmail(input.email);
        if (duplicate && duplicate.id !== userId) {
          throw new ConflictError('A user with this email already exists', 'EMAIL_ALREADY_EXISTS');
        }
      }

      const passwordHash = input.password
        ? await this.passwordHasher.hash(input.password)
        : undefined;

      let imageName: string | undefined;
      let imagePath: string | undefined;

      if (file) {
        const uploaded = await this.imageService.imageUpload(file, 'profiles');
        uploadedImagePath = uploaded.imagePath;
        imageName = uploaded.imageName;
        imagePath = uploaded.imagePath;
      }

      const updated = await this.userRepository.updateUser(userId, {
        fullName: input.fullName,
        email: input.email,
        passwordHash,
        imageName,
        imagePath,
      });

      if (!updated) {
        throw new NotFoundError('User not found', 'USER_NOT_FOUND');
      }

      if (uploadedImagePath && existing.imagePath && existing.imagePath !== uploadedImagePath) {
        await this.imageService.deleteImage(existing.imagePath).catch(() => undefined);
      }

      await this.redisClient.del(getUserProfileCacheKey(userId));

      return toPublicUser(updated);
    } catch (error) {
      if (uploadedImagePath) {
        await this.imageService.deleteImage(uploadedImagePath).catch(() => undefined);
      }
      throw error;
    }
  }

  public async getProfileImage(
    userId: number
  ): Promise<RetrievedImageResult & { imageName: string }> {
    const user = await this.userRepository.findById(userId);
    if (!user || user.deletedAt || !user.imagePath) {
      throw new NotFoundError('Profile image not found', 'PROFILE_IMAGE_NOT_FOUND');
    }

    const image = await this.imageService.getImage(user.imagePath);
    return {
      ...image,
      imageName: user.imageName ?? image.fileName,
    };
  }
}
