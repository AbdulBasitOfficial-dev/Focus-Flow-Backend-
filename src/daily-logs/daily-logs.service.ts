import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectModel, InjectConnection } from '@nestjs/mongoose';
import { Model, Types, Connection } from 'mongoose';
import {
  DailyLog,
  DailyLogDocument,
  LogStatus,
} from './schemas/daily-log.schema';
import { CreateDailyLogDto, UpdateDailyLogDto, CompleteTaskDto } from './dto';
import { TasksService } from '../tasks/tasks.service';
import { TaskScoresService } from '../task-scores/task-scores.service';
import { StreaksService, StreakUpdateResult } from '../streaks/streaks.service';
import { ScoreEngineService } from '../score-engine/score-engine.service';
import {
  MilestonesService,
  MilestoneCheckResult,
} from '../milestones/milestones.service';
import { TitlesService, TitleAwardResult } from '../titles/titles.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface CompleteTaskResult {
  dailyLog: DailyLog;
  score: {
    totalPoints: number;
    weeklyPoints: number;
    monthlyPoints: number;
  };
  streak: {
    currentStreak: number;
    longestStreak: number;
    streakIncreased: boolean;
  };
  pointsEarned: number;
  milestones: {
    achieved: boolean;
    rewards: MilestoneCheckResult['rewards'];
  };
  title: {
    awarded: boolean;
    newTitle?: TitleAwardResult['title'];
    previousTitle?: TitleAwardResult['previousTitle'];
  };
}

@Injectable()
export class DailyLogsService {
  constructor(
    @InjectModel(DailyLog.name) private dailyLogModel: Model<DailyLogDocument>,
    @InjectConnection() private connection: Connection,
    private tasksService: TasksService,
    private taskScoresService: TaskScoresService,
    private streaksService: StreaksService,
    private scoreEngineService: ScoreEngineService,
    private milestonesService: MilestonesService,
    private titlesService: TitlesService,
    private notificationsService: NotificationsService,
  ) {}

  /**
   * Complete a task for a specific date
   * Uses MongoDB transactions to ensure atomicity
   *
   * Flow:
   * 1) Validate task belongs to user
   * 2) Create or update daily log
   * 3) Calculate points from difficulty + rewardPoints
   * 4) Update TaskScore totals
   * 5) Update Streak
   * 6) Check and award milestones
   * 7) Check and assign titles
   * 8) Return comprehensive result
   */
  async completeTask(
    userId: string,
    completeTaskDto: CompleteTaskDto,
  ): Promise<CompleteTaskResult> {
    const { taskId, date } = completeTaskDto;

    // 1) Validate task belongs to user
    const task = await this.tasksService.findOne(taskId, userId);

    if (!task.isActive) {
      throw new ConflictException('Cannot complete an inactive task');
    }

    // Start MongoDB session for transaction
    const session = await this.connection.startSession();

    try {
      let result: CompleteTaskResult;

      await session.withTransaction(async () => {
        // 2) Create or update daily log
        const existingLog = await this.dailyLogModel
          .findOne({
            userId: new Types.ObjectId(userId),
            taskId: new Types.ObjectId(taskId),
            date,
          })
          .session(session)
          .exec();

        // 3) Calculate points based on difficulty and reward
        const difficultyMultiplier = task.difficulty;
        const pointsEarned = task.rewardPoints * difficultyMultiplier;

        let dailyLog: DailyLogDocument;

        if (existingLog) {
          // Update existing log
          if (existingLog.status === LogStatus.COMPLETED) {
            throw new ConflictException('Task already completed for this date');
          }

          dailyLog = (await this.dailyLogModel
            .findByIdAndUpdate(
              existingLog._id,
              {
                status: LogStatus.COMPLETED,
                pointsEarned,
                completedAt: new Date(),
              },
              { new: true, session },
            )
            .exec())!;
        } else {
          // Create new log
          const [newLog] = await this.dailyLogModel.create(
            [
              {
                userId: new Types.ObjectId(userId),
                taskId: new Types.ObjectId(taskId),
                date,
                status: LogStatus.COMPLETED,
                pointsEarned,
                completedAt: new Date(),
              },
            ],
            { session },
          );
          dailyLog = newLog;
        }

        // 4) Update TaskScore totals using ScoreEngine
        const scoreResult = await this.scoreEngineService.updateTaskScore(
          userId,
          taskId,
          pointsEarned,
        );

        // 5) Update Streak
        const completionDate = new Date(date);
        const streakResult = await this.streaksService.updateStreakOnCompletion(
          userId,
          taskId,
          completionDate,
        );

        // 6) Check and award milestones
        const milestoneResult = await this.milestonesService.checkMilestones(
          userId,
          taskId,
          scoreResult.taskScore!.totalPoints,
        );

        // 7) Check and assign titles (using total user points)
        const userTotalPoints =
          await this.scoreEngineService.getUserTotalPoints(userId);
        const titleResult = await this.titlesService.assignTitleIfEligible(
          userId,
          userTotalPoints,
          taskId,
        );

        // 8) Build comprehensive result
        result = {
          dailyLog,
          score: {
            totalPoints: scoreResult.taskScore!.totalPoints,
            weeklyPoints: scoreResult.taskScore!.weeklyPoints,
            monthlyPoints: scoreResult.taskScore!.monthlyPoints,
          },
          streak: {
            currentStreak: streakResult.currentStreak,
            longestStreak: streakResult.longestStreak,
            streakIncreased: streakResult.streakIncreased,
          },
          pointsEarned,
          milestones: {
            achieved: milestoneResult.achieved,
            rewards: milestoneResult.rewards,
          },
          title: {
            awarded: titleResult.awarded,
            newTitle: titleResult.title,
            previousTitle: titleResult.previousTitle,
          },
        };

        // 9) Trigger notifications (async, don't wait)
        this.triggerNotifications(
          userId,
          task.title,
          milestoneResult,
          titleResult,
          streakResult,
        );
      });

      return result!;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Trigger notifications for achievements (non-blocking)
   */
  private async triggerNotifications(
    userId: string,
    taskTitle: string,
    milestoneResult: MilestoneCheckResult,
    titleResult: TitleAwardResult,
    streakResult: StreakUpdateResult,
  ): Promise<void> {
    try {
      // Notify for each milestone achieved
      for (const reward of milestoneResult.rewards) {
        await this.notificationsService.notifyMilestoneUnlocked(
          userId,
          reward.rewardText,
          taskTitle,
          reward.targetPoints,
        );
      }

      // Notify for title unlock
      if (titleResult.awarded && titleResult.title) {
        await this.notificationsService.notifyTitleUnlocked(
          userId,
          titleResult.title.name,
          titleResult.title.icon,
          titleResult.previousTitle?.name,
        );
      }

      // Notify for streak milestones (7, 14, 30, 60, 100 days)
      const streakMilestones = [7, 14, 30, 60, 100];
      if (
        streakResult.streakIncreased &&
        streakMilestones.includes(streakResult.currentStreak)
      ) {
        await this.notificationsService.notifyStreakMilestone(
          userId,
          taskTitle,
          streakResult.currentStreak,
        );
      }
    } catch (error) {
      // Log but don't fail the main operation
      console.error('Failed to send notifications:', error);
    }
  }

  async create(
    userId: string,
    createDailyLogDto: CreateDailyLogDto,
  ): Promise<DailyLog> {
    // Verify task belongs to user
    const task = await this.tasksService.findOne(
      createDailyLogDto.taskId,
      userId,
    );

    // Check if log already exists for this date
    const existingLog = await this.dailyLogModel
      .findOne({
        userId: new Types.ObjectId(userId),
        taskId: new Types.ObjectId(createDailyLogDto.taskId),
        date: createDailyLogDto.date,
      })
      .exec();

    if (existingLog) {
      throw new ConflictException(
        'Daily log already exists for this task and date',
      );
    }

    // Calculate points based on status
    let pointsEarned = 0;
    if (createDailyLogDto.status === LogStatus.COMPLETED) {
      pointsEarned = task.rewardPoints;
    } else if (createDailyLogDto.status === LogStatus.MISSED) {
      pointsEarned = -task.penaltyPoints;
    }

    const dailyLog = await this.dailyLogModel.create({
      userId: new Types.ObjectId(userId),
      taskId: new Types.ObjectId(createDailyLogDto.taskId),
      date: createDailyLogDto.date,
      status: createDailyLogDto.status,
      pointsEarned,
      ...(createDailyLogDto.status === LogStatus.COMPLETED && {
        completedAt: new Date(),
      }),
    });

    return dailyLog;
  }

  async findByUserAndDate(userId: string, date: string): Promise<DailyLog[]> {
    return this.dailyLogModel
      .find({ userId: new Types.ObjectId(userId), date })
      .populate('taskId')
      .exec();
  }

  async findByUserAndDateRange(
    userId: string,
    startDate: string,
    endDate: string,
  ): Promise<DailyLog[]> {
    return this.dailyLogModel
      .find({
        userId: new Types.ObjectId(userId),
        date: { $gte: startDate, $lte: endDate },
      })
      .populate('taskId')
      .exec();
  }

  async findByTask(userId: string, taskId: string): Promise<DailyLog[]> {
    // Verify task belongs to user
    await this.tasksService.findOne(taskId, userId);

    return this.dailyLogModel
      .find({ taskId: new Types.ObjectId(taskId) })
      .sort({ date: -1 })
      .exec();
  }

  async update(
    logId: string,
    userId: string,
    updateDailyLogDto: UpdateDailyLogDto,
  ): Promise<DailyLog> {
    const log = await this.dailyLogModel.findById(logId).exec();

    if (!log) {
      throw new NotFoundException('Daily log not found');
    }

    if (log.userId.toString() !== userId) {
      throw new NotFoundException('Daily log not found');
    }

    // Recalculate points if status changed
    if (updateDailyLogDto.status && updateDailyLogDto.status !== log.status) {
      const task = await this.tasksService.findOne(
        log.taskId.toString(),
        userId,
      );

      let pointsEarned = 0;
      if (updateDailyLogDto.status === LogStatus.COMPLETED) {
        pointsEarned = task.rewardPoints;
      } else if (updateDailyLogDto.status === LogStatus.MISSED) {
        pointsEarned = -task.penaltyPoints;
      }

      const updatedLog = await this.dailyLogModel
        .findByIdAndUpdate(
          logId,
          {
            ...updateDailyLogDto,
            pointsEarned,
            ...(updateDailyLogDto.status === LogStatus.COMPLETED
              ? { completedAt: new Date() }
              : { $unset: { completedAt: 1 } }),
          },
          { new: true },
        )
        .exec();

      return updatedLog!;
    }

    const updatedLog = await this.dailyLogModel
      .findByIdAndUpdate(logId, updateDailyLogDto, { new: true })
      .exec();

    return updatedLog!;
  }

  async getCompletionStats(
    userId: string,
    taskId: string,
  ): Promise<{
    total: number;
    completed: number;
    missed: number;
    skipped: number;
    completionRate: number;
  }> {
    const logs = await this.dailyLogModel
      .find({
        userId: new Types.ObjectId(userId),
        taskId: new Types.ObjectId(taskId),
      })
      .exec();

    const total = logs.length;
    const completed = logs.filter(
      (l) => l.status === LogStatus.COMPLETED,
    ).length;
    const missed = logs.filter((l) => l.status === LogStatus.MISSED).length;
    const skipped = logs.filter((l) => l.status === LogStatus.SKIPPED).length;
    const completionRate = total > 0 ? (completed / total) * 100 : 0;

    return { total, completed, missed, skipped, completionRate };
  }
}
