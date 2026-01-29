import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto, LoginUserDto, UpdateUserDto } from './dto';
import { Public, Roles, CurrentUser } from '../auth/decorators';
import { UserRole } from './schemas/focus-flow-user.schema';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  /**
   * User Registration / Signup
   * POST /users/signup
   */
  @Public()
  @Post('signup')
  @HttpCode(HttpStatus.CREATED)
  async signup(@Body() createUserDto: CreateUserDto) {
    return this.userService.signup(createUserDto);
  }

  /**
   * User Login / Authentication
   * POST /users/login
   */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() loginUserDto: LoginUserDto) {
    return this.userService.login(loginUserDto);
  }

  /**
   * Get Current User Profile
   * GET /users/me
   */
  @Get('me')
  async getProfile(@CurrentUser('userId') userId: string) {
    return this.userService.getProfile(userId);
  }

  /**
   * Update User Account (self or admin)
   * PATCH /users/:id
   */
  @Patch(':id')
  async updateUser(
    @Param('id') userId: string,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser('userId') currentUserId: string,
    @CurrentUser('role') currentUserRole: UserRole,
  ) {
    return this.userService.updateUser(
      userId,
      updateUserDto,
      currentUserId,
      currentUserRole,
    );
  }

  /**
   * Delete User Account (self or admin)
   * DELETE /users/:id
   */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteUser(
    @Param('id') userId: string,
    @CurrentUser('userId') currentUserId: string,
    @CurrentUser('role') currentUserRole: UserRole,
  ) {
    return this.userService.deleteUser(userId, currentUserId, currentUserRole);
  }

  /**
   * Get All Users (Admin only)
   * GET /users
   */
  @Roles(UserRole.ADMIN)
  @Get()
  async getAllUsers() {
    return this.userService.getAllUsers();
  }

  /**
   * Get User by ID (Admin only)
   * GET /users/:id
   */
  @Roles(UserRole.ADMIN)
  @Get(':id')
  async getUserById(@Param('id') userId: string) {
    return this.userService.getUserById(userId);
  }
}
