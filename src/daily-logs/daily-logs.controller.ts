import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { DailyLogsService } from './daily-logs.service';
import { CreateDailyLogDto, UpdateDailyLogDto, CompleteTaskDto } from './dto';
import { CurrentUser } from '../auth/decorators';

@Controller('daily-logs')
export class DailyLogsController {
  constructor(private readonly dailyLogsService: DailyLogsService) {}

  /**
   * Complete a task for a specific date
   * POST /daily-logs/complete
   *
   * This endpoint:
   * 1) Validates task belongs to user
   * 2) Creates or updates daily log
   * 3) Calculates points from difficulty + rewardPoints
   * 4) Updates TaskScore totals
   * 5) Updates Streak
   * 6) Returns updated score + streak
   *
   * Uses MongoDB transactions for atomicity
   */
  @Post('complete')
  @HttpCode(HttpStatus.OK)
  completeTask(
    @CurrentUser('userId') userId: string,
    @Body() completeTaskDto: CompleteTaskDto,
  ) {
    return this.dailyLogsService.completeTask(userId, completeTaskDto);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser('userId') userId: string,
    @Body() createDailyLogDto: CreateDailyLogDto,
  ) {
    return this.dailyLogsService.create(userId, createDailyLogDto);
  }

  @Get('date/:date')
  findByDate(
    @CurrentUser('userId') userId: string,
    @Param('date') date: string,
  ) {
    return this.dailyLogsService.findByUserAndDate(userId, date);
  }

  @Get('range')
  findByDateRange(
    @CurrentUser('userId') userId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.dailyLogsService.findByUserAndDateRange(
      userId,
      startDate,
      endDate,
    );
  }

  @Get('task/:taskId')
  findByTask(
    @CurrentUser('userId') userId: string,
    @Param('taskId') taskId: string,
  ) {
    return this.dailyLogsService.findByTask(userId, taskId);
  }

  @Get('stats/:taskId')
  getStats(
    @CurrentUser('userId') userId: string,
    @Param('taskId') taskId: string,
  ) {
    return this.dailyLogsService.getCompletionStats(userId, taskId);
  }

  @Patch(':id')
  update(
    @Param('id') logId: string,
    @CurrentUser('userId') userId: string,
    @Body() updateDailyLogDto: UpdateDailyLogDto,
  ) {
    return this.dailyLogsService.update(logId, userId, updateDailyLogDto);
  }
}
