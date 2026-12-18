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
  QueryParams,
  Res,
} from 'routing-controllers';
import { Service } from 'typedi';
import { SystemRole } from '../constants/roles.constants';
import {
  CreateUserRequest,
  ListUsersQueryRequest,
  UpdateUserRequest,
  UserIdParamRequest,
} from '../requests/UserRequest';
import { UserService } from '../services/UserService';
import { getIO } from '../socket/socket';
import { AuthenticatedUser } from '../types/authTypes';

@Service()
@JsonController('/users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post('/')
  @Authorized([SystemRole.ADMIN])
  public async createUser(
    @Body() body: CreateUserRequest,
    @Res() res: Response
  ): Promise<Response> {
    const user = await this.userService.createUser(body);
    return res.status(201).send({
      success: true,
      message: 'User created successfully',
      data: user,
    });
  }

  @Get('/')
  @Authorized()
  public async getUsers(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @QueryParams() query: ListUsersQueryRequest,
    @Res() res: Response
  ): Promise<Response> {
    const result = await this.userService.getUsers(query, currentUser.role);
    return res.status(200).send({
      success: true,
      message: 'Users retrieved successfully',
      data: result.items,
      meta: result.meta,
    });
  }

  @Get('/:id')
  @Authorized()
  public async getUserById(
    @Params() params: UserIdParamRequest,
    @Res() res: Response
  ): Promise<Response> {
    const user = await this.userService.getUserById(params.id);
    return res.status(200).send({
      success: true,
      message: 'User retrieved successfully',
      data: user,
    });
  }

  @Put('/:id')
  @Authorized([SystemRole.ADMIN])
  public async updateUser(
    @Params() params: UserIdParamRequest,
    @Body() body: UpdateUserRequest,
    @Res() res: Response
  ): Promise<Response> {
    const user = await this.userService.updateUser(params.id, body);
    return res.status(200).send({
      success: true,
      message: 'User updated successfully',
      data: user,
    });
  }

  @Put('/:id/deactivate')
  @Authorized([SystemRole.ADMIN])
  public async deactivateUser(
    @CurrentUser({ required: true }) currentUser: AuthenticatedUser,
    @Params() params: UserIdParamRequest,
    @Res() res: Response
  ): Promise<Response> {
    const result = await this.userService.deactivateUser(currentUser.id, params.id);
    getIO()?.in(`user:${params.id}`).disconnectSockets(true);
    return res.status(200).send({
      success: true,
      message: 'User deactivated successfully',
      data: result,
    });
  }
}
