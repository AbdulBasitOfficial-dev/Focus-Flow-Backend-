import { Controller, Get, Param, Query } from '@nestjs/common';
import { StreaksService } from './streaks.service';
import { CurrentUser } from '../auth/decorators';
import { Streak } from './schemas/streak.schema';

@Controller('streaks')
export class StreaksController {
  constructor(private readonly streaksService: StreaksService) {}

  /**
   * Transform a streak document with populated taskId into a flat response
   * with task details exposed as top-level fields for frontend consumption
   */
  private transformStreakResponse(streak: any) {
    const streakObj = streak.toObject ? streak.toObject() : streak;
    const task = streakObj.taskId;

    return {
      _id: streakObj._id,
      userId: streakObj.userId,
      taskId: task?._id || streakObj.taskId,
      currentStreak: streakObj.currentStreak || 0,
      longestStreak: streakObj.longestStreak || 0,
      lastCompletedDate: streakObj.lastCompletedDate,
      lastCompletedAt: streakObj.lastCompletedDate, // Alias for frontend compatibility
      createdAt: streakObj.createdAt,
      updatedAt: streakObj.updatedAt,
      // Task details - flattened for easier frontend access
      taskTitle: task?.title || null,
      taskDescription: task?.description || null,
      taskFrequency: task?.frequency || null,
      taskDifficulty: task?.difficulty || null,
      taskRewardPoints: task?.rewardPoints || null,
      taskPenaltyPoints: task?.penaltyPoints || null,
      taskIsActive: task?.isActive !== undefined ? task.isActive : null,
    };
  }

  /**
   * Transform an array of streaks
   */
  private transformStreakArray(streaks: any[]) {
    return streaks.map((streak) => this.transformStreakResponse(streak));
  }

  @Get()
  async getAllStreaks(@CurrentUser('userId') userId: string) {
    const streaks = await this.streaksService.getAllStreaksByUser(userId);
    return this.transformStreakArray(streaks);
  }

  @Get('active')
  async getActiveStreaks(@CurrentUser('userId') userId: string) {
    const streaks = await this.streaksService.getActiveStreaks(userId);
    return this.transformStreakArray(streaks);
  }

  @Get('longest')
  async getLongestStreaks(
    @CurrentUser('userId') userId: string,
    @Query('limit') limit?: string,
  ) {
    const streaks = await this.streaksService.getLongestStreaks(
      userId,
      limit ? parseInt(limit) : 5,
    );
    return this.transformStreakArray(streaks);
  }

  @Get('task/:taskId')
  async getStreakByTask(
    @CurrentUser('userId') userId: string,
    @Param('taskId') taskId: string,
  ) {
    const streak = await this.streaksService.getStreakByTask(userId, taskId);
    return this.transformStreakResponse(streak);
  }
}
