import { Response } from 'express';
import {
  Authorized,
  Body,
  CurrentUser,
  Get,
  JsonController,
  Params,
  Post,
  Put,
  Res,
  UploadedFile,
  UseBefore,
} from 'routing-controllers';
import { Service } from 'typedi';
import { authRateLimiter } from '../middleware/rateLimitMiddleware';
import { profileImageMulterOptions } from '../middleware/uploadMiddleware';
import { EditProfileRequest, LoginRequest } from '../requests/AuthRequest';
import { UserIdParamRequest } from '../requests/UserRequest';
import { AuthService } from '../services/AuthService';
import { AuthenticatedUser } from '../types/authTypes';

@Service()
@JsonController('/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('/login')
  @UseBefore(authRateLimiter)
  public async login(
    @Body() body: LoginRequest,
    @Res() res: Response
  ): Promise<Response> {
    const result = await this.authService.login(body);
    return res.status(200).send({
      success: true,
      message: 'Login successful',
      data: result,
    });
  }

  @Post('/logout')
  @Authorized()
  public async logout(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Res() res: Response
  ): Promise<Response> {
    await this.authService.logout(user.id);
    return res.status(200).send({
      success: true,
      message: 'Logged out successfully',
      data: { loggedOut: true },
    });
  }

  @Get('/me')
  @Authorized()
  public async me(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Res() res: Response
  ): Promise<Response> {
    const currentUser = await this.authService.getCurrentUser(user.id);
    return res.status(200).send({
      success: true,
      message: 'Authenticated user retrieved',
      data: currentUser,
    });
  }

  @Put('/edit-profile')
  @Authorized()
  public async editProfile(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Body({ required: false }) body: EditProfileRequest,
    @UploadedFile('image', { options: profileImageMulterOptions, required: false })
    file: Express.Multer.File | undefined,
    @Res() res: Response
  ): Promise<Response> {
    const updatedUser = await this.authService.editProfile(
      user.id,
      body ?? new EditProfileRequest(),
      file
    );
    return res.status(200).send({
      success: true,
      message: 'Profile updated successfully',
      data: updatedUser,
    });
  }

  @Get('/profile-image/:id')
  @Authorized()
  public async getProfileImage(
    @Params() params: UserIdParamRequest,
    @Res() res: Response
  ): Promise<Response> {
    const { stream, size, mimeType, imageName } = await this.authService.getProfileImage(params.id);

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', String(size));
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(imageName)}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    stream.on('error', (error) => {
      if (!res.headersSent) {
        res.status(500).send({
          success: false,
          message: 'Failed to stream profile image',
          errorCode: 'IMAGE_STREAM_ERROR',
        });
      } else {
        res.destroy(error);
      }
    });

    return stream.pipe(res);
  }
}
