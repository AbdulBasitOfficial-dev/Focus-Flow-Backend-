import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { TaskScore, TaskScoreDocument } from './schemas/task-score.schema';

@Injectable()
export class TaskScoresService {
  constructor(
    @InjectModel(TaskScore.name)
    private taskScoreModel: Model<TaskScoreDocument>,
  ) {}

  async getOrCreateScore(
    userId: string,
    taskId: string,
  ): Promise<TaskScoreDocument> {
    let score = await this.taskScoreModel
      .findOne({
        userId: new Types.ObjectId(userId),
        taskId: new Types.ObjectId(taskId),
      })
      .exec();

    if (!score) {
      score = await this.taskScoreModel.create({
        userId: new Types.ObjectId(userId),
        taskId: new Types.ObjectId(taskId),
        totalPoints: 0,
        weeklyPoints: 0,
        monthlyPoints: 0,
      });
    }

    return score;
  }

  async addPoints(
    userId: string,
    taskId: string,
    points: number,
  ): Promise<TaskScore> {
    const score = await this.getOrCreateScore(userId, taskId);

    const updatedScore = await this.taskScoreModel
      .findByIdAndUpdate(
        score._id,
        {
          $inc: {
            totalPoints: points,
            weeklyPoints: points,
            monthlyPoints: points,
          },
          lastUpdated: new Date(),
        },
        { new: true },
      )
      .exec();

    return updatedScore!;
  }

  async getScoreByTask(userId: string, taskId: string): Promise<TaskScore> {
    return this.getOrCreateScore(userId, taskId);
  }

  async getAllScoresByUser(userId: string): Promise<TaskScore[]> {
    return this.taskScoreModel
      .find({ userId: new Types.ObjectId(userId) })
      .populate('taskId')
      .exec();
  }

  async getTotalPointsByUser(userId: string): Promise<number> {
    const result = await this.taskScoreModel.aggregate([
      { $match: { userId: new Types.ObjectId(userId) } },
      { $group: { _id: null, total: { $sum: '$totalPoints' } } },
    ]);

    return result.length > 0 ? result[0].total : 0;
  }

  async resetWeeklyPoints(): Promise<void> {
    await this.taskScoreModel.updateMany({}, { weeklyPoints: 0 }).exec();
  }

  async resetMonthlyPoints(): Promise<void> {
    await this.taskScoreModel.updateMany({}, { monthlyPoints: 0 }).exec();
  }

  async getLeaderboard(limit: number = 10): Promise<any[]> {
    return this.taskScoreModel.aggregate([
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
      { $unwind: '$user' },
      {
        $project: {
          _id: 0,
          userId: '$_id',
          name: '$user.name',
          totalPoints: 1,
        },
      },
    ]);
  }
}
