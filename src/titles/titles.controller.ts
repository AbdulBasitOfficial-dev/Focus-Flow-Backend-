import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { TitlesService } from './titles.service';
import { CreateTitleDto, UpdateTitleDto } from './dto';
import { Public, Roles, CurrentUser } from '../auth/decorators';
import { UserRole } from '../user/schemas/focus-flow-user.schema';

@Controller('titles')
export class TitlesController {
  constructor(private readonly titlesService: TitlesService) {}

  // ============ User Title Endpoints ============

  /**
   * Get current user's earned titles
   * GET /titles/my-titles
   */
  @Get('my-titles')
  getMyTitles(@CurrentUser('userId') userId: string) {
    return this.titlesService.getUserTitles(userId);
  }

  /**
   * Get current user's active title
   * GET /titles/my-current
   */
  @Get('my-current')
  getMyCurrentTitle(@CurrentUser('userId') userId: string) {
    return this.titlesService.getCurrentTitle(userId);
  }

  /**
   * Get comprehensive title info for dashboard
   * GET /titles/my-info?points=1500
   */
  @Get('my-info')
  getMyTitleInfo(
    @CurrentUser('userId') userId: string,
    @Query('points') points: string,
  ) {
    return this.titlesService.getUserTitleInfo(userId, parseInt(points) || 0);
  }

  /**
   * Set a specific earned title as active
   * PATCH /titles/set-active/:userTitleId
   */
  @Patch('set-active/:userTitleId')
  setActiveTitle(
    @CurrentUser('userId') userId: string,
    @Param('userTitleId') userTitleId: string,
  ) {
    return this.titlesService.setActiveTitle(userId, userTitleId);
  }

  // ============ System Title Endpoints (Admin) ============

  @Roles(UserRole.ADMIN)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createTitleDto: CreateTitleDto) {
    return this.titlesService.create(createTitleDto);
  }

  @Public()
  @Get()
  findAll() {
    return this.titlesService.findAll();
  }

  @Public()
  @Get('for-points')
  getTitleForPoints(@Query('points') points: string) {
    return this.titlesService.getTitleForPoints(parseInt(points));
  }

  @Public()
  @Get('next')
  getNextTitle(@Query('currentPoints') currentPoints: string) {
    return this.titlesService.getNextTitle(parseInt(currentPoints));
  }

  @Public()
  @Get(':id')
  findOne(@Param('id') titleId: string) {
    return this.titlesService.findOne(titleId);
  }

  @Roles(UserRole.ADMIN)
  @Patch(':id')
  update(@Param('id') titleId: string, @Body() updateTitleDto: UpdateTitleDto) {
    return this.titlesService.update(titleId, updateTitleDto);
  }

  @Roles(UserRole.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(@Param('id') titleId: string) {
    return this.titlesService.remove(titleId);
  }

  @Roles(UserRole.ADMIN)
  @Post('seed')
  @HttpCode(HttpStatus.CREATED)
  seedDefaults() {
    return this.titlesService.seedDefaultTitles();
  }
}
