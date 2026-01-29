import { Controller, Get, Param, Query } from '@nestjs/common';
import { TaskScoresService } from './task-scores.service';
import { CurrentUser, Public } from '../auth/decorators';

@Controller('task-scores')
export class TaskScoresController {
  constructor(private readonly taskScoresService: TaskScoresService) {}

  @Get()
  getAllScores(@CurrentUser('userId') userId: string) {
    return this.taskScoresService.getAllScoresByUser(userId);
  }

  @Get('total')
  getTotalPoints(@CurrentUser('userId') userId: string) {
    return this.taskScoresService.getTotalPointsByUser(userId);
  }

  @Get('task/:taskId')
  getScoreByTask(
    @CurrentUser('userId') userId: string,
    @Param('taskId') taskId: string,
  ) {
    return this.taskScoresService.getScoreByTask(userId, taskId);
  }

  @Public()
  @Get('leaderboard')
  getLeaderboard(@Query('limit') limit?: string) {
    return this.taskScoresService.getLeaderboard(limit ? parseInt(limit) : 10);
  }
}
