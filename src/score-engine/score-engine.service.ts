import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  TaskScore,
  TaskScoreDocument,
} from '../task-scores/schemas/task-score.schema';
import {
  FocusFlowUser,
  FocusFlowUserDocument,
} from '../user/schemas/focus-flow-user.schema';

export interface ScoreUpdateResult {
  taskScore?: {
    taskId: string;
    totalPoints: number;
    weeklyPoints: number;
    monthlyPoints: number;
  };
  userTotalPoints?: number;
  deltaPoints: number;
}

@Injectable()
export class ScoreEngineService {
  private readonly logger = new Logger(ScoreEngineService.name);

  constructor(
    @InjectModel(TaskScore.name)
    private taskScoreModel: Model<TaskScoreDocument>,
    @InjectModel(FocusFlowUser.name)
    private userModel: Model<FocusFlowUserDocument>,
  ) {}

  /**
   * Update task-specific score
   * @param userId - User ID
   * @param taskId - Task ID
   * @param deltaPoints - Points to add (can be negative for penalties)
   */
  async updateTaskScore(
    userId: string,
    taskId: string,
    deltaPoints: number,
  ): Promise<ScoreUpdateResult> {
    const userObjectId = new Types.ObjectId(userId);
    const taskObjectId = new Types.ObjectId(taskId);

    // Find or create task score
    let taskScore = await this.taskScoreModel
      .findOne({
        userId: userObjectId,
        taskId: taskObjectId,
      })
      .exec();

    if (!taskScore) {
      taskScore = await this.taskScoreModel.create({
        userId: userObjectId,
        taskId: taskObjectId,
        totalPoints: 0,
        weeklyPoints: 0,
        monthlyPoints: 0,
      });
    }

    // Update scores
    const updatedScore = await this.taskScoreModel
      .findByIdAndUpdate(
        taskScore._id,
        {
          $inc: {
            totalPoints: deltaPoints,
            weeklyPoints: deltaPoints,
            monthlyPoints: deltaPoints,
          },
          lastUpdated: new Date(),
        },
        { new: true },
      )
      .exec();

    return {
      taskScore: {
        taskId,
        totalPoints: updatedScore!.totalPoints,
        weeklyPoints: updatedScore!.weeklyPoints,
        monthlyPoints: updatedScore!.monthlyPoints,
      },
      deltaPoints,
    };
  }

  /**
   * Get total points across all tasks for a user
   */
  async getUserTotalPoints(userId: string): Promise<number> {
    const result = await this.taskScoreModel.aggregate([
      { $match: { userId: new Types.ObjectId(userId) } },
      { $group: { _id: null, total: { $sum: '$totalPoints' } } },
    ]);

    return result.length > 0 ? result[0].total : 0;
  }

  /**
   * Get weekly points across all tasks for a user
   */
  async getUserWeeklyPoints(userId: string): Promise<number> {
    const result = await this.taskScoreModel.aggregate([
      { $match: { userId: new Types.ObjectId(userId) } },
      { $group: { _id: null, total: { $sum: '$weeklyPoints' } } },
    ]);

    return result.length > 0 ? result[0].total : 0;
  }

  /**
   * Get monthly points across all tasks for a user
   */
  async getUserMonthlyPoints(userId: string): Promise<number> {
    const result = await this.taskScoreModel.aggregate([
      { $match: { userId: new Types.ObjectId(userId) } },
      { $group: { _id: null, total: { $sum: '$monthlyPoints' } } },
    ]);

    return result.length > 0 ? result[0].total : 0;
  }

  /**
   * Get comprehensive user score summary
   */
  async getUserScoreSummary(userId: string): Promise<{
    totalPoints: number;
    weeklyPoints: number;
    monthlyPoints: number;
    taskScores: TaskScoreDocument[];
  }> {
    const taskScores = await this.taskScoreModel
      .find({ userId: new Types.ObjectId(userId) })
      .populate('taskId')
      .exec();

    const totalPoints = taskScores.reduce((sum, s) => sum + s.totalPoints, 0);
    const weeklyPoints = taskScores.reduce((sum, s) => sum + s.weeklyPoints, 0);
    const monthlyPoints = taskScores.reduce(
      (sum, s) => sum + s.monthlyPoints,
      0,
    );

    return {
      totalPoints,
      weeklyPoints,
      monthlyPoints,
      taskScores,
    };
  }

  /**
   * Reset weekly points for all task scores
   * Runs every Monday at 00:00
   */
  @Cron(CronExpression.EVERY_WEEK)
  async resetWeeklyCounters(): Promise<void> {
    this.logger.log('Resetting weekly points counters...');

    const result = await this.taskScoreModel
      .updateMany({}, { $set: { weeklyPoints: 0 } })
      .exec();

    this.logger.log(
      `Reset weekly points for ${result.modifiedCount} task scores`,
    );
  }

  /**
   * Reset monthly points for all task scores
   * Runs on the 1st of every month at 00:00
   */
  @Cron(CronExpression.EVERY_1ST_DAY_OF_MONTH_AT_MIDNIGHT)
  async resetMonthlyCounters(): Promise<void> {
    this.logger.log('Resetting monthly points counters...');

    const result = await this.taskScoreModel
      .updateMany({}, { $set: { monthlyPoints: 0 } })
      .exec();

    this.logger.log(
      `Reset monthly points for ${result.modifiedCount} task scores`,
    );
  }

  /**
   * Manual reset for testing purposes
   */
  async manualResetWeekly(): Promise<{ modifiedCount: number }> {
    const result = await this.taskScoreModel
      .updateMany({}, { $set: { weeklyPoints: 0 } })
      .exec();
    return { modifiedCount: result.modifiedCount };
  }

  /**
   * Manual reset for testing purposes
   */
  async manualResetMonthly(): Promise<{ modifiedCount: number }> {
    const result = await this.taskScoreModel
      .updateMany({}, { $set: { monthlyPoints: 0 } })
      .exec();
    return { modifiedCount: result.modifiedCount };
  }

  /**
   * Get leaderboard by total points
   */
  async getLeaderboard(limit: number = 10): Promise<
    {
      userId: string;
      name: string;
      totalPoints: number;
      rank: number;
    }[]
  > {
    const results = await this.taskScoreModel.aggregate([
      { $group: { _id: '$userId', totalPoints: { $sum: '$totalPoints' } } },
      { $sort: { totalPoints: -1 } },
      { $limit: limit },
      {
        $lookup: {
          from: 'focusflowusers',
          localField: '_id',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          userId: { $toString: '$_id' },
          name: { $ifNull: ['$user.name', 'Unknown'] },
          totalPoints: 1,
        },
      },
    ]);

    return results.map((r, index) => ({
      ...r,
      rank: index + 1,
    }));
  }
}
