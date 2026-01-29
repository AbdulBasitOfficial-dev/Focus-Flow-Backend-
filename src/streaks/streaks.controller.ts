import { Controller, Get, Param, Query } from '@nestjs/common';
import { StreaksService } from './streaks.service';
import { CurrentUser } from '../auth/decorators';

@Controller('streaks')
export class StreaksController {
  constructor(private readonly streaksService: StreaksService) {}

  @Get()
  getAllStreaks(@CurrentUser('userId') userId: string) {
    return this.streaksService.getAllStreaksByUser(userId);
  }

  @Get('active')
  getActiveStreaks(@CurrentUser('userId') userId: string) {
    return this.streaksService.getActiveStreaks(userId);
  }

  @Get('longest')
  getLongestStreaks(
    @CurrentUser('userId') userId: string,
    @Query('limit') limit?: string,
  ) {
    return this.streaksService.getLongestStreaks(
      userId,
      limit ? parseInt(limit) : 5,
    );
  }

  @Get('task/:taskId')
  getStreakByTask(
    @CurrentUser('userId') userId: string,
    @Param('taskId') taskId: string,
  ) {
    return this.streaksService.getStreakByTask(userId, taskId);
  }
}
