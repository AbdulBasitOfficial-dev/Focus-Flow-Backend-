import { Injectable, Logger } from '@nestjs/common';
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
import {
  Milestone,
  MilestoneDocument,
} from '../milestones/schemas/milestone.schema';
import {
  UserTitle,
  UserTitleDocument,
} from '../titles/schemas/user-title.schema';

export interface DashboardOverview {
  user: {
    userId: string;
    currentTitle: {
      name: string;
      icon: string;
    } | null;
  };
  score: {
    totalPoints: number;
    weeklyPoints: number;
    monthlyPoints: number;
    rank?: number;
  };
  streaks: {
    activeCount: number;
    longestCurrent: number;
    longestEver: number;
  };
  today: {
    date: string;
    totalTasks: number;
    completedTasks: number;
    completionPercent: number;
    pendingTasks: number;
  };
  milestones: {
    totalAchieved: number;
    totalPending: number;
    recentAchievements: {
      rewardText: string;
      achievedAt: Date;
    }[];
  };
}

export interface DashboardTask {
  taskId: string;
  title: string;
  description: string;
  difficulty: number;
  frequency: string;
  isActive: boolean;
  score: {
    totalPoints: number;
    weeklyPoints: number;
    monthlyPoints: number;
  };
  streak: {
    currentStreak: number;
    longestStreak: number;
  };
  todayStatus: 'completed' | 'pending' | 'missed' | null;
  completionRate: number;
  lastCompletedDate: Date | null;
}

export interface DashboardHistory {
  range: string;
  startDate: string;
  endDate: string;
  dailyStats: {
    date: string;
    totalTasks: number;
    completedTasks: number;
    missedTasks: number;
    skippedTasks: number;
    pointsEarned: number;
    completionPercent: number;
  }[];
  summary: {
    totalDays: number;
    totalCompleted: number;
    totalMissed: number;
    totalPointsEarned: number;
    averageCompletionRate: number;
    bestDay: {
      date: string;
      completedTasks: number;
    } | null;
  };
}

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    @InjectModel(Task.name) private taskModel: Model<TaskDocument>,
    @InjectModel(DailyLog.name) private dailyLogModel: Model<DailyLogDocument>,
    @InjectModel(TaskScore.name)
    private taskScoreModel: Model<TaskScoreDocument>,
    @InjectModel(Streak.name) private streakModel: Model<StreakDocument>,
    @InjectModel(Milestone.name)
    private milestoneModel: Model<MilestoneDocument>,
    @InjectModel(UserTitle.name)
    private userTitleModel: Model<UserTitleDocument>,
  ) {}

  /**
   * GET /dashboard/overview
   * Returns comprehensive dashboard overview using aggregation pipelines
   */
  async getOverview(userId: string): Promise<DashboardOverview> {
    const userObjectId = new Types.ObjectId(userId);
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

    // Run aggregations in parallel for performance
    const [scoreAgg, streakAgg, todayAgg, milestoneAgg, currentTitle] =
      await Promise.all([
        // Score aggregation
        this.taskScoreModel.aggregate([
          { $match: { userId: userObjectId } },
          {
            $group: {
              _id: null,
              totalPoints: { $sum: '$totalPoints' },
              weeklyPoints: { $sum: '$weeklyPoints' },
              monthlyPoints: { $sum: '$monthlyPoints' },
            },
          },
        ]),

        // Streak aggregation
        this.streakModel.aggregate([
          { $match: { userId: userObjectId } },
          {
            $group: {
              _id: null,
              activeCount: {
                $sum: { $cond: [{ $gt: ['$currentStreak', 0] }, 1, 0] },
              },
              longestCurrent: { $max: '$currentStreak' },
              longestEver: { $max: '$longestStreak' },
            },
          },
        ]),

        // Today's completion aggregation
        this.getTodayStats(userObjectId, today),

        // Milestone aggregation
        this.milestoneModel.aggregate([
          { $match: { userId: userObjectId } },
          {
            $facet: {
              counts: [
                {
                  $group: {
                    _id: null,
                    totalAchieved: {
                      $sum: { $cond: ['$achieved', 1, 0] },
                    },
                    totalPending: {
                      $sum: { $cond: ['$achieved', 0, 1] },
                    },
                  },
                },
              ],
              recent: [
                { $match: { achieved: true } },
                { $sort: { achievedAt: -1 } },
                { $limit: 3 },
                { $project: { rewardText: 1, achievedAt: 1 } },
              ],
            },
          },
        ]),

        // Current title
        this.userTitleModel
          .findOne({ userId: userObjectId, isActive: true })
          .exec(),
      ]);

    // Extract results with defaults
    const score = scoreAgg[0] || {
      totalPoints: 0,
      weeklyPoints: 0,
      monthlyPoints: 0,
    };
    const streaks = streakAgg[0] || {
      activeCount: 0,
      longestCurrent: 0,
      longestEver: 0,
    };
    const milestoneData = milestoneAgg[0] || { counts: [], recent: [] };
    const milestoneCounts = milestoneData.counts[0] || {
      totalAchieved: 0,
      totalPending: 0,
    };

    return {
      user: {
        userId,
        currentTitle: currentTitle
          ? { name: currentTitle.titleName, icon: currentTitle.icon }
          : null,
      },
      score: {
        totalPoints: score.totalPoints,
        weeklyPoints: score.weeklyPoints,
        monthlyPoints: score.monthlyPoints,
      },
      streaks: {
        activeCount: streaks.activeCount,
        longestCurrent: streaks.longestCurrent,
        longestEver: streaks.longestEver,
      },
      today: todayAgg,
      milestones: {
        totalAchieved: milestoneCounts.totalAchieved,
        totalPending: milestoneCounts.totalPending,
        recentAchievements: milestoneData.recent,
      },
    };
  }

  /**
   * GET /dashboard/tasks
   * Returns per-task details with scores, streaks, and today's status
   */
  async getTasks(userId: string): Promise<DashboardTask[]> {
    const userObjectId = new Types.ObjectId(userId);
    const today = new Date().toISOString().split('T')[0];

    // Get all tasks with their related data
    const tasksWithData = await this.taskModel.aggregate([
      { $match: { userId: userObjectId } },
      {
        $lookup: {
          from: 'taskscores',
          let: { taskId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$taskId', '$$taskId'] },
                    { $eq: ['$userId', userObjectId] },
                  ],
                },
              },
            },
          ],
          as: 'scoreData',
        },
      },
      {
        $lookup: {
          from: 'streaks',
          let: { taskId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$taskId', '$$taskId'] },
                    { $eq: ['$userId', userObjectId] },
                  ],
                },
              },
            },
          ],
          as: 'streakData',
        },
      },
      {
        $lookup: {
          from: 'dailylogs',
          let: { taskId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$taskId', '$$taskId'] },
                    { $eq: ['$userId', userObjectId] },
                    { $eq: ['$date', today] },
                  ],
                },
              },
            },
          ],
          as: 'todayLog',
        },
      },
      {
        $lookup: {
          from: 'dailylogs',
          let: { taskId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$taskId', '$$taskId'] },
                    { $eq: ['$userId', userObjectId] },
                  ],
                },
              },
            },
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                completed: {
                  $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
                },
              },
            },
          ],
          as: 'completionStats',
        },
      },
      {
        $project: {
          taskId: { $toString: '$_id' },
          title: 1,
          description: 1,
          difficulty: 1,
          frequency: 1,
          isActive: 1,
          score: {
            totalPoints: {
              $ifNull: [{ $arrayElemAt: ['$scoreData.totalPoints', 0] }, 0],
            },
            weeklyPoints: {
              $ifNull: [{ $arrayElemAt: ['$scoreData.weeklyPoints', 0] }, 0],
            },
            monthlyPoints: {
              $ifNull: [{ $arrayElemAt: ['$scoreData.monthlyPoints', 0] }, 0],
            },
          },
          streak: {
            currentStreak: {
              $ifNull: [{ $arrayElemAt: ['$streakData.currentStreak', 0] }, 0],
            },
            longestStreak: {
              $ifNull: [{ $arrayElemAt: ['$streakData.longestStreak', 0] }, 0],
            },
          },
          todayStatus: { $arrayElemAt: ['$todayLog.status', 0] },
          lastCompletedDate: {
            $arrayElemAt: ['$streakData.lastCompletedDate', 0],
          },
          completionStats: { $arrayElemAt: ['$completionStats', 0] },
        },
      },
    ]);

    return tasksWithData.map((task) => ({
      taskId: task.taskId,
      title: task.title,
      description: task.description || '',
      difficulty: task.difficulty,
      frequency: task.frequency,
      isActive: task.isActive,
      score: task.score,
      streak: task.streak,
      todayStatus: task.todayStatus || 'pending',
      completionRate:
        task.completionStats?.total > 0
          ? Math.round(
              (task.completionStats.completed / task.completionStats.total) *
                100,
            )
          : 0,
      lastCompletedDate: task.lastCompletedDate || null,
    }));
  }

  /**
   * GET /dashboard/history?range=7d
   * Returns historical data with daily breakdown
   */
  async getHistory(
    userId: string,
    range: string = '7d',
  ): Promise<DashboardHistory> {
    const userObjectId = new Types.ObjectId(userId);

    // Parse range
    const days = this.parseRange(range);
    const endDate = new Date();
    endDate.setHours(23, 59, 59, 999);

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days + 1);
    startDate.setHours(0, 0, 0, 0);

    const startDateStr = startDate.toISOString().split('T')[0];
    const endDateStr = endDate.toISOString().split('T')[0];

    // Get daily logs in range
    const dailyStats = await this.dailyLogModel.aggregate([
      {
        $match: {
          userId: userObjectId,
          date: { $gte: startDateStr, $lte: endDateStr },
        },
      },
      {
        $group: {
          _id: '$date',
          totalTasks: { $sum: 1 },
          completedTasks: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
          missedTasks: {
            $sum: { $cond: [{ $eq: ['$status', 'missed'] }, 1, 0] },
          },
          skippedTasks: {
            $sum: { $cond: [{ $eq: ['$status', 'skipped'] }, 1, 0] },
          },
          pointsEarned: { $sum: '$pointsEarned' },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          date: '$_id',
          totalTasks: 1,
          completedTasks: 1,
          missedTasks: 1,
          skippedTasks: 1,
          pointsEarned: 1,
          completionPercent: {
            $cond: [
              { $gt: ['$totalTasks', 0] },
              {
                $multiply: [
                  { $divide: ['$completedTasks', '$totalTasks'] },
                  100,
                ],
              },
              0,
            ],
          },
        },
      },
    ]);

    // Fill in missing dates with empty data
    const filledStats = this.fillMissingDates(
      dailyStats,
      startDateStr,
      endDateStr,
    );

    // Calculate summary
    const totalCompleted = filledStats.reduce(
      (sum, d) => sum + d.completedTasks,
      0,
    );
    const totalMissed = filledStats.reduce((sum, d) => sum + d.missedTasks, 0);
    const totalPointsEarned = filledStats.reduce(
      (sum, d) => sum + d.pointsEarned,
      0,
    );
    const daysWithData = filledStats.filter((d) => d.totalTasks > 0);
    const averageCompletionRate =
      daysWithData.length > 0
        ? daysWithData.reduce((sum, d) => sum + d.completionPercent, 0) /
          daysWithData.length
        : 0;

    // Find best day
    const bestDay = filledStats.reduce(
      (best, day) => {
        if (!best || day.completedTasks > best.completedTasks) {
          return day;
        }
        return best;
      },
      null as (typeof filledStats)[0] | null,
    );

    return {
      range,
      startDate: startDateStr,
      endDate: endDateStr,
      dailyStats: filledStats,
      summary: {
        totalDays: days,
        totalCompleted,
        totalMissed,
        totalPointsEarned,
        averageCompletionRate: Math.round(averageCompletionRate * 100) / 100,
        bestDay:
          bestDay && bestDay.completedTasks > 0
            ? { date: bestDay.date, completedTasks: bestDay.completedTasks }
            : null,
      },
    };
  }

  // ============ Helper Methods ============

  private async getTodayStats(
    userObjectId: Types.ObjectId,
    today: string,
  ): Promise<DashboardOverview['today']> {
    // Get total active tasks
    const totalTasks = await this.taskModel.countDocuments({
      userId: userObjectId,
      isActive: true,
    });

    // Get today's completed tasks
    const todayLogs = await this.dailyLogModel.aggregate([
      {
        $match: {
          userId: userObjectId,
          date: today,
        },
      },
      {
        $group: {
          _id: null,
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
        },
      },
    ]);

    const completedTasks = todayLogs[0]?.completed || 0;
    const completionPercent =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return {
      date: today,
      totalTasks,
      completedTasks,
      completionPercent,
      pendingTasks: totalTasks - completedTasks,
    };
  }

  private parseRange(range: string): number {
    const match = range.match(/^(\d+)([dwm])$/);
    if (!match) {
      return 7; // Default to 7 days
    }

    const value = parseInt(match[1]);
    const unit = match[2];

    switch (unit) {
      case 'd':
        return value;
      case 'w':
        return value * 7;
      case 'm':
        return value * 30;
      default:
        return 7;
    }
  }

  private fillMissingDates(
    stats: DashboardHistory['dailyStats'],
    startDate: string,
    endDate: string,
  ): DashboardHistory['dailyStats'] {
    const result: DashboardHistory['dailyStats'] = [];
    const statsMap = new Map(stats.map((s) => [s.date, s]));

    const current = new Date(startDate);
    const end = new Date(endDate);

    while (current <= end) {
      const dateStr = current.toISOString().split('T')[0];
      const existing = statsMap.get(dateStr);

      if (existing) {
        result.push(existing);
      } else {
        result.push({
          date: dateStr,
          totalTasks: 0,
          completedTasks: 0,
          missedTasks: 0,
          skippedTasks: 0,
          pointsEarned: 0,
          completionPercent: 0,
        });
      }

      current.setDate(current.getDate() + 1);
    }

    return result;
  }
}
