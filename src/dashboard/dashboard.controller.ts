import { Controller, Get, Query } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { CurrentUser } from '../auth/decorators';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  /**
   * GET /dashboard/overview
   * Returns comprehensive dashboard overview:
   * - totalScore (total, weekly, monthly)
   * - active streaks
   * - today completion %
   * - milestones progress
   * - current title
   */
  @Get('overview')
  getOverview(@CurrentUser('userId') userId: string) {
    return this.dashboardService.getOverview(userId);
  }

  /**
   * GET /dashboard/tasks
   * Returns per-task details:
   * - task info
   * - score (total, weekly, monthly)
   * - streak (current, longest)
   * - today's status
   * - completion rate
   */
  @Get('tasks')
  getTasks(@CurrentUser('userId') userId: string) {
    return this.dashboardService.getTasks(userId);
  }

  /**
   * GET /dashboard/history?range=7d
   * Returns historical data with daily breakdown
   *
   * Range formats:
   * - Xd = X days (e.g., 7d, 14d, 30d)
   * - Xw = X weeks (e.g., 1w, 2w, 4w)
   * - Xm = X months (e.g., 1m, 3m)
   */
  @Get('history')
  getHistory(
    @CurrentUser('userId') userId: string,
    @Query('range') range: string = '7d',
  ) {
    return this.dashboardService.getHistory(userId, range);
  }
}
