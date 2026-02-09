import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Streak, StreakDocument } from './schemas/streak.schema';

export interface StreakUpdateResult {
  currentStreak: number;
  longestStreak: number;
  lastCompletedDate: Date | null;
  streakBroken: boolean;
  streakIncreased: boolean;
}

@Injectable()
export class StreaksService {
  private readonly logger = new Logger(StreaksService.name);

  constructor(
    @InjectModel(Streak.name) private streakModel: Model<StreakDocument>,
  ) {}

  /**
   * Get or create a streak record for a user-task pair
   */
  async getOrCreateStreak(
    userId: string,
    taskId: string,
  ): Promise<StreakDocument> {
    let streak = await this.streakModel
      .findOne({
        userId: new Types.ObjectId(userId),
        taskId: new Types.ObjectId(taskId),
      })
      .exec();

    if (!streak) {
      streak = await this.streakModel.create({
        userId: new Types.ObjectId(userId),
        taskId: new Types.ObjectId(taskId),
        currentStreak: 0,
        longestStreak: 0,
      });
    }

    return streak;
  }

  /**
   * Update streak when a task is completed
   * Rules:
   * - If completing on consecutive day, increment streak
   * - If completing on same day, keep streak unchanged
   * - If more than 1 day gap, reset streak to 1
   */
  async updateStreakOnCompletion(
    userId: string,
    taskId: string,
    completionDate: Date | string,
  ): Promise<StreakUpdateResult> {
    const streak = await this.getOrCreateStreak(userId, taskId);
    const date = new Date(completionDate);
    date.setHours(0, 0, 0, 0);

    let newCurrentStreak = 1;
    let streakBroken = false;
    let streakIncreased = false;

    if (streak.lastCompletedDate) {
      const lastDate = new Date(streak.lastCompletedDate);
      lastDate.setHours(0, 0, 0, 0);

      const diffTime = date.getTime() - lastDate.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays === 0) {
        // Same day completion - keep streak unchanged
        newCurrentStreak = streak.currentStreak;
        this.logger.debug(
          `Same day completion for task ${taskId}, streak unchanged: ${newCurrentStreak}`,
        );
      } else if (diffDays === 1) {
        // Consecutive day - increment streak
        newCurrentStreak = streak.currentStreak + 1;
        streakIncreased = true;
        this.logger.debug(
          `Consecutive day for task ${taskId}, streak increased to: ${newCurrentStreak}`,
        );
      } else if (diffDays > 1) {
        // Gap of more than 1 day - streak was broken, reset to 1
        streakBroken = true;
        newCurrentStreak = 1;
        this.logger.debug(
          `Streak broken for task ${taskId} (${diffDays} days gap), reset to 1`,
        );
      } else if (diffDays < 0) {
        // Completion date is before last completed date (backdating)
        // Keep current streak, don't update lastCompletedDate
        newCurrentStreak = streak.currentStreak;
        this.logger.warn(
          `Backdated completion for task ${taskId}, streak unchanged`,
        );
      }
    } else {
      // First completion ever
      streakIncreased = true;
      this.logger.debug(`First completion for task ${taskId}, streak set to 1`);
    }

    const newLongestStreak = Math.max(streak.longestStreak, newCurrentStreak);

    const updatedStreak = await this.streakModel
      .findByIdAndUpdate(
        streak._id,
        {
          currentStreak: newCurrentStreak,
          longestStreak: newLongestStreak,
          lastCompletedDate: date,
        },
        { new: true },
      )
      .exec();

    return {
      currentStreak: updatedStreak!.currentStreak,
      longestStreak: updatedStreak!.longestStreak,
      lastCompletedDate: updatedStreak!.lastCompletedDate,
      streakBroken,
      streakIncreased,
    };
  }

  /**
   * Break streak if task was missed on a specific date
   * Rules:
   * - If the date is after lastCompletedDate, reset currentStreak to 0
   * - longestStreak remains unchanged
   */
  async breakStreakIfMissed(
    userId: string,
    taskId: string,
    missedDate: Date | string,
  ): Promise<StreakUpdateResult> {
    const streak = await this.getOrCreateStreak(userId, taskId);
    const date = new Date(missedDate);
    date.setHours(0, 0, 0, 0);

    let streakBroken = false;

    if (streak.lastCompletedDate) {
      const lastDate = new Date(streak.lastCompletedDate);
      lastDate.setHours(0, 0, 0, 0);

      const diffTime = date.getTime() - lastDate.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

      // Only break streak if the missed date is after the last completion
      if (diffDays > 0 && streak.currentStreak > 0) {
        streakBroken = true;
        this.logger.debug(
          `Streak broken for task ${taskId} due to missed date`,
        );
      }
    }

    if (streakBroken) {
      const updatedStreak = await this.streakModel
        .findByIdAndUpdate(streak._id, { currentStreak: 0 }, { new: true })
        .exec();

      return {
        currentStreak: 0,
        longestStreak: updatedStreak!.longestStreak,
        lastCompletedDate: updatedStreak!.lastCompletedDate,
        streakBroken: true,
        streakIncreased: false,
      };
    }

    return {
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      lastCompletedDate: streak.lastCompletedDate,
      streakBroken: false,
      streakIncreased: false,
    };
  }

  /**
   * Check and break all streaks that should be broken due to missed days
   * This can be called via a cron job to automatically process streak breaks
   */
  async processExpiredStreaks(): Promise<{ brokenCount: number }> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    // Find all streaks where lastCompletedDate is before yesterday and currentStreak > 0
    const result = await this.streakModel
      .updateMany(
        {
          currentStreak: { $gt: 0 },
          lastCompletedDate: { $lt: yesterday },
        },
        { $set: { currentStreak: 0 } },
      )
      .exec();

    this.logger.log(`Processed ${result.modifiedCount} expired streaks`);

    return { brokenCount: result.modifiedCount };
  }

  /**
   * Get streak for a specific task
   */
  async getStreakByTask(
    userId: string,
    taskId: string,
  ): Promise<StreakDocument> {
    const streak = await this.getOrCreateStreak(userId, taskId);
    // Populate the taskId field to get task details
    const populatedStreak = await this.streakModel
      .findById(streak._id)
      .populate('taskId')
      .exec();
    return populatedStreak!;
  }

  /**
   * Get all streaks for a user
   */
  async getAllStreaksByUser(userId: string): Promise<Streak[]> {
    return this.streakModel
      .find({ userId: new Types.ObjectId(userId) })
      .populate('taskId')
      .exec();
  }

  /**
   * Get active streaks (currentStreak > 0) for a user
   */
  async getActiveStreaks(userId: string): Promise<Streak[]> {
    return this.streakModel
      .find({ userId: new Types.ObjectId(userId), currentStreak: { $gt: 0 } })
      .populate('taskId')
      .exec();
  }

  /**
   * Get top N longest streaks for a user
   */
  async getLongestStreaks(
    userId: string,
    limit: number = 5,
  ): Promise<Streak[]> {
    return this.streakModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ longestStreak: -1 })
      .limit(limit)
      .populate('taskId')
      .exec();
  }

  /**
   * Get streak statistics for a user
   */
  async getStreakStats(userId: string): Promise<{
    totalActiveStreaks: number;
    longestCurrentStreak: number;
    longestEverStreak: number;
    averageStreak: number;
  }> {
    const streaks = await this.streakModel
      .find({ userId: new Types.ObjectId(userId) })
      .exec();

    const activeStreaks = streaks.filter((s) => s.currentStreak > 0);
    const longestCurrentStreak = streaks.reduce(
      (max, s) => Math.max(max, s.currentStreak),
      0,
    );
    const longestEverStreak = streaks.reduce(
      (max, s) => Math.max(max, s.longestStreak),
      0,
    );
    const averageStreak =
      streaks.length > 0
        ? streaks.reduce((sum, s) => sum + s.currentStreak, 0) / streaks.length
        : 0;

    return {
      totalActiveStreaks: activeStreaks.length,
      longestCurrentStreak,
      longestEverStreak,
      averageStreak: Math.round(averageStreak * 100) / 100,
    };
  }
}
