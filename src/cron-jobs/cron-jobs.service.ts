import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Task, TaskDocument } from '../tasks/schemas/task.schema';
import {
  DailyLog,
  DailyLogDocument,
  LogStatus,
} from '../daily-logs/schemas/daily-log.schema';
import {
  TaskScore,
  TaskScoreDocument,
} from '../task-scores/schemas/task-score.schema';
import { Streak, StreakDocument } from '../streaks/schemas/streak.schema';
import { NotificationsService } from '../notifications/notifications.service';

export interface CronJobResult {
  jobName: string;
  executedAt: Date;
  affectedUsers: number;
  details: Record<string, any>;
}

@Injectable()
export class CronJobsService {
  private readonly logger = new Logger(CronJobsService.name);

  constructor(
    @InjectModel(Task.name) private taskModel: Model<TaskDocument>,
    @InjectModel(DailyLog.name) private dailyLogModel: Model<DailyLogDocument>,
    @InjectModel(TaskScore.name)
    private taskScoreModel: Model<TaskScoreDocument>,
    @InjectModel(Streak.name) private streakModel: Model<StreakDocument>,
    private notificationsService: NotificationsService,
  ) {}

  /**
   * Daily midnight cron job
   * Runs at 00:05 to give time for any late completions
   */
  @Cron('5 0 * * *', { name: 'dailyMidnightJob' })
  async handleDailyMidnightJob(): Promise<CronJobResult> {
    this.logger.log('=== Starting Daily Midnight Cron Job ===');
    const executedAt = new Date();

    // Yesterday's date (the day we're processing)
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    this.logger.log(`Processing missed tasks for: ${yesterdayStr}`);

    try {
      // Step 1: Detect missed tasks and generate logs
      const missedResult = await this.processMissedTasks(yesterdayStr);

      // Step 2: Break streaks for missed tasks
      const streakResult = await this.processExpiredStreaks(yesterdayStr);

      // Step 3: Apply penalties
      const penaltyResult = await this.applyPenalties(yesterdayStr);

      const result: CronJobResult = {
        jobName: 'dailyMidnightJob',
        executedAt,
        affectedUsers: missedResult.affectedUsers,
        details: {
          date: yesterdayStr,
          missedLogs: missedResult.logsCreated,
          streaksBroken: streakResult.brokenCount,
          penaltiesApplied: penaltyResult.penaltiesApplied,
          totalPenaltyPoints: penaltyResult.totalPenaltyPoints,
        },
      };

      this.logger.log(`=== Daily Midnight Job Complete ===`);
      this.logger.log(`Results: ${JSON.stringify(result.details)}`);

      return result;
    } catch (error) {
      this.logger.error(
        `Daily midnight job failed: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Weekly reset - runs every Monday at 00:00
   */
  @Cron(CronExpression.EVERY_WEEK, { name: 'weeklyResetJob' })
  async handleWeeklyReset(): Promise<CronJobResult> {
    this.logger.log('=== Starting Weekly Reset Cron Job ===');
    const executedAt = new Date();

    try {
      const result = await this.taskScoreModel.updateMany(
        {},
        { $set: { weeklyPoints: 0 } },
      );

      this.logger.log(
        `Weekly points reset for ${result.modifiedCount} task scores`,
      );

      return {
        jobName: 'weeklyResetJob',
        executedAt,
        affectedUsers: 0, // Can't easily determine unique users
        details: {
          scoresReset: result.modifiedCount,
        },
      };
    } catch (error) {
      this.logger.error(
        `Weekly reset job failed: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Monthly reset - runs on 1st of each month at 00:00
   */
  @Cron(CronExpression.EVERY_1ST_DAY_OF_MONTH_AT_MIDNIGHT, {
    name: 'monthlyResetJob',
  })
  async handleMonthlyReset(): Promise<CronJobResult> {
    this.logger.log('=== Starting Monthly Reset Cron Job ===');
    const executedAt = new Date();

    try {
      const result = await this.taskScoreModel.updateMany(
        {},
        { $set: { monthlyPoints: 0 } },
      );

      this.logger.log(
        `Monthly points reset for ${result.modifiedCount} task scores`,
      );

      return {
        jobName: 'monthlyResetJob',
        executedAt,
        affectedUsers: 0,
        details: {
          scoresReset: result.modifiedCount,
        },
      };
    } catch (error) {
      this.logger.error(
        `Monthly reset job failed: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Cleanup old notifications - runs daily at 03:00
   */
  @Cron('0 3 * * *', { name: 'cleanupNotificationsJob' })
  async handleNotificationCleanup(): Promise<CronJobResult> {
    this.logger.log('=== Starting Notification Cleanup Job ===');
    const executedAt = new Date();

    try {
      const result =
        await this.notificationsService.cleanupOldNotifications(30);

      this.logger.log(`Cleaned up ${result.deletedCount} old notifications`);

      return {
        jobName: 'cleanupNotificationsJob',
        executedAt,
        affectedUsers: 0,
        details: {
          deletedNotifications: result.deletedCount,
        },
      };
    } catch (error) {
      this.logger.error(
        `Notification cleanup job failed: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  // ============ Helper Methods ============

  /**
   * Process missed tasks and generate empty daily logs
   */
  private async processMissedTasks(date: string): Promise<{
    affectedUsers: number;
    logsCreated: number;
  }> {
    this.logger.log(`Processing missed tasks for date: ${date}`);

    // Get all active tasks
    const activeTasks = await this.taskModel.find({ isActive: true }).exec();

    // Group by user
    const tasksByUser = new Map<string, TaskDocument[]>();
    for (const task of activeTasks) {
      const userId = task.userId.toString();
      if (!tasksByUser.has(userId)) {
        tasksByUser.set(userId, []);
      }
      tasksByUser.get(userId)!.push(task);
    }

    let logsCreated = 0;
    const affectedUsers = new Set<string>();

    for (const [userId, tasks] of tasksByUser) {
      for (const task of tasks) {
        // Check if log already exists for this task and date
        const existingLog = await this.dailyLogModel
          .findOne({
            userId: task.userId,
            taskId: task._id,
            date,
          })
          .exec();

        if (!existingLog) {
          // Create missed log
          await this.dailyLogModel.create({
            userId: task.userId,
            taskId: task._id,
            date,
            status: LogStatus.MISSED,
            pointsEarned: -task.penaltyPoints,
          });

          logsCreated++;
          affectedUsers.add(userId);

          this.logger.debug(
            `Created missed log for task ${task._id} on ${date}`,
          );
        }
      }
    }

    this.logger.log(
      `Created ${logsCreated} missed logs for ${affectedUsers.size} users`,
    );

    return {
      affectedUsers: affectedUsers.size,
      logsCreated,
    };
  }

  /**
   * Process expired streaks and break them
   */
  private async processExpiredStreaks(date: string): Promise<{
    brokenCount: number;
  }> {
    this.logger.log(`Processing expired streaks for date: ${date}`);

    const dateObj = new Date(date);
    dateObj.setHours(0, 0, 0, 0);

    // Find streaks that should be broken
    // Streak is broken if lastCompletedDate is before the date and currentStreak > 0
    const expiredStreaks = await this.streakModel
      .find({
        currentStreak: { $gt: 0 },
        lastCompletedDate: { $lt: dateObj },
      })
      .populate('taskId')
      .exec();

    let brokenCount = 0;

    for (const streak of expiredStreaks) {
      const previousStreak = streak.currentStreak;

      // Break the streak
      await this.streakModel.findByIdAndUpdate(streak._id, {
        currentStreak: 0,
      });

      brokenCount++;

      // Send notification
      const taskTitle = (streak.taskId as any)?.title || 'Unknown Task';
      await this.notificationsService.notifyStreakBroken(
        streak.userId.toString(),
        taskTitle,
        previousStreak,
      );

      this.logger.debug(
        `Broke ${previousStreak}-day streak for task ${streak.taskId}`,
      );
    }

    this.logger.log(`Broke ${brokenCount} expired streaks`);

    return { brokenCount };
  }

  /**
   * Apply penalties for missed tasks
   */
  private async applyPenalties(date: string): Promise<{
    penaltiesApplied: number;
    totalPenaltyPoints: number;
  }> {
    this.logger.log(`Applying penalties for missed tasks on: ${date}`);

    // Get all missed logs for the date
    const missedLogs = await this.dailyLogModel
      .find({ date, status: LogStatus.MISSED })
      .populate('taskId')
      .exec();

    let penaltiesApplied = 0;
    let totalPenaltyPoints = 0;

    for (const log of missedLogs) {
      const task = log.taskId as any;
      const penaltyPoints = Math.abs(log.pointsEarned);

      // Update task score
      await this.taskScoreModel.findOneAndUpdate(
        { userId: log.userId, taskId: log.taskId },
        {
          $inc: {
            totalPoints: -penaltyPoints,
            weeklyPoints: -penaltyPoints,
            monthlyPoints: -penaltyPoints,
          },
          lastUpdated: new Date(),
        },
        { upsert: true },
      );

      penaltiesApplied++;
      totalPenaltyPoints += penaltyPoints;

      // Send notification
      const taskTitle = task?.title || 'Unknown Task';
      await this.notificationsService.notifyPenaltyApplied(
        log.userId.toString(),
        taskTitle,
        penaltyPoints,
      );

      this.logger.debug(
        `Applied ${penaltyPoints} point penalty for task ${log.taskId}`,
      );
    }

    this.logger.log(
      `Applied ${penaltiesApplied} penalties totaling ${totalPenaltyPoints} points`,
    );

    return {
      penaltiesApplied,
      totalPenaltyPoints,
    };
  }

  // ============ Manual Trigger Methods (for testing) ============

  /**
   * Manually trigger the daily midnight job
   */
  async triggerDailyJob(date?: string): Promise<CronJobResult> {
    const targetDate = date || new Date().toISOString().split('T')[0];
    this.logger.log(`Manually triggering daily job for: ${targetDate}`);

    const missedResult = await this.processMissedTasks(targetDate);
    const streakResult = await this.processExpiredStreaks(targetDate);
    const penaltyResult = await this.applyPenalties(targetDate);

    return {
      jobName: 'manualDailyJob',
      executedAt: new Date(),
      affectedUsers: missedResult.affectedUsers,
      details: {
        date: targetDate,
        missedLogs: missedResult.logsCreated,
        streaksBroken: streakResult.brokenCount,
        penaltiesApplied: penaltyResult.penaltiesApplied,
        totalPenaltyPoints: penaltyResult.totalPenaltyPoints,
      },
    };
  }
}
