import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import {
  FocusFlowUser,
  FocusFlowUserDocument,
  UserRole,
} from './schemas/focus-flow-user.schema';
import { CreateUserDto, LoginUserDto, UpdateUserDto } from './dto';

@Injectable()
export class UserService {
  constructor(
    @InjectModel(FocusFlowUser.name)
    private userModel: Model<FocusFlowUserDocument>,
    private jwtService: JwtService,
  ) {}

  async signup(
    createUserDto: CreateUserDto,
  ): Promise<{ user: Partial<FocusFlowUser>; token: string }> {
    const { email, password, name, role } = createUserDto;

    // Check if user already exists
    const existingUser = await this.userModel.findOne({ email }).exec();
    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    // Hash password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Create user
    const user = await this.userModel.create({
      name,
      email,
      password: hashedPassword,
      role: role || UserRole.USER,
    });

    // Generate JWT token
    const token = this.generateToken(user);

    return {
      user: {
        name: user.name,
        email: user.email,
        role: user.role,
      },
      token,
    };
  }

  async login(
    loginUserDto: LoginUserDto,
  ): Promise<{ user: Partial<FocusFlowUser>; token: string }> {
    const { email, password } = loginUserDto;

    // Find user with password field
    const user = await this.userModel
      .findOne({ email })
      .select('+password')
      .exec();
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // Generate JWT token
    const token = this.generateToken(user);

    return {
      user: {
        name: user.name,
        email: user.email,
        role: user.role,
      },
      token,
    };
  }

  async getProfile(userId: string): Promise<FocusFlowUser> {
    const user = await this.userModel.findById(userId).exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async updateUser(
    userId: string,
    updateUserDto: UpdateUserDto,
    currentUserId: string,
    currentUserRole: UserRole,
  ): Promise<FocusFlowUser> {
    // Check authorization
    if (userId !== currentUserId && currentUserRole !== UserRole.ADMIN) {
      throw new ForbiddenException('You can only update your own account');
    }

    const user = await this.userModel.findById(userId).exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // If password is being updated, hash it
    if (updateUserDto.password) {
      const saltRounds = 10;
      updateUserDto.password = await bcrypt.hash(
        updateUserDto.password,
        saltRounds,
      );
    }

    // Check if email is being changed to an existing email
    if (updateUserDto.email && updateUserDto.email !== user.email) {
      const existingUser = await this.userModel
        .findOne({ email: updateUserDto.email })
        .exec();
      if (existingUser) {
        throw new ConflictException('Email is already in use');
      }
    }

    const updatedUser = await this.userModel
      .findByIdAndUpdate(userId, updateUserDto, { new: true })
      .exec();

    return updatedUser!;
  }

  async deleteUser(
    userId: string,
    currentUserId: string,
    currentUserRole: UserRole,
  ): Promise<{ message: string }> {
    // Check authorization
    if (userId !== currentUserId && currentUserRole !== UserRole.ADMIN) {
      throw new ForbiddenException('You can only delete your own account');
    }

    const user = await this.userModel.findById(userId).exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }

    await this.userModel.findByIdAndDelete(userId).exec();

    return { message: 'User deleted successfully' };
  }

  async getAllUsers(): Promise<FocusFlowUser[]> {
    return this.userModel.find().exec();
  }

  async getUserById(userId: string): Promise<FocusFlowUser> {
    const user = await this.userModel.findById(userId).exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  private generateToken(user: FocusFlowUserDocument): string {
    const payload = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
    };
    return this.jwtService.sign(payload);
  }
}
