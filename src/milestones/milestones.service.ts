import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Milestone,
  MilestoneDocument,
  RewardType,
} from './schemas/milestone.schema';
import { CreateMilestoneDto, UpdateMilestoneDto } from './dto';
import { TasksService } from '../tasks/tasks.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface MilestoneCheckResult {
  achieved: boolean;
  newlyAchieved: Milestone[];
  rewards: {
    milestoneId: string;
    rewardText: string;
    rewardType: RewardType;
    targetPoints: number;
    achievedAt: Date;
  }[];
  totalAchieved: number;
  totalPending: number;
}

@Injectable()
export class MilestonesService {
  private readonly logger = new Logger(MilestonesService.name);

  constructor(
    @InjectModel(Milestone.name)
    private milestoneModel: Model<MilestoneDocument>,
    private tasksService: TasksService,
    private notificationsService: NotificationsService,
  ) {}

  /**
   * Check and award milestones when points threshold is reached
   * Returns detailed info about newly achieved milestones and rewards
   */
  async checkMilestones(
    userId: string,
    taskId: string,
    totalPoints: number,
  ): Promise<MilestoneCheckResult> {
    const userObjectId = new Types.ObjectId(userId);
    const taskObjectId = new Types.ObjectId(taskId);

    // Find unachieved milestones that can now be achieved
    const unachievedMilestones = await this.milestoneModel
      .find({
        userId: userObjectId,
        taskId: taskObjectId,
        achieved: false,
        targetPoints: { $lte: totalPoints },
      })
      .sort({ targetPoints: 1 })
      .exec();

    const newlyAchieved: Milestone[] = [];
    const rewards: MilestoneCheckResult['rewards'] = [];

    for (const milestone of unachievedMilestones) {
      const achievedAt = new Date();

      const updated = await this.milestoneModel
        .findByIdAndUpdate(
          milestone._id,
          { achieved: true, achievedAt },
          { new: true },
        )
        .populate('taskId')
        .exec();

      if (updated) {
        newlyAchieved.push(updated);
        rewards.push({
          milestoneId: updated._id.toString(),
          rewardText: updated.rewardText,
          rewardType: updated.rewardType,
          targetPoints: updated.targetPoints,
          achievedAt,
        });

        this.logger.log(
          `Milestone achieved: "${updated.rewardText}" for user ${userId}, task ${taskId}`,
        );

        // Send notification for the achieved milestone
        try {
          const taskTitle = (updated.taskId as any)?.title || 'your task';
          await this.notificationsService.notifyMilestoneUnlocked(
            userId,
            updated.rewardText,
            taskTitle,
            updated.targetPoints,
          );
        } catch (notifyError) {
          this.logger.warn(
            `Failed to send milestone notification: ${notifyError.message}`,
          );
        }
      }
    }

    // Get counts for summary
    const totalAchieved = await this.milestoneModel.countDocuments({
      userId: userObjectId,
      taskId: taskObjectId,
      achieved: true,
    });

    const totalPending = await this.milestoneModel.countDocuments({
      userId: userObjectId,
      taskId: taskObjectId,
      achieved: false,
    });

    return {
      achieved: newlyAchieved.length > 0,
      newlyAchieved,
      rewards,
      totalAchieved,
      totalPending,
    };
  }

  /**
   * Create default milestones for a task
   */
  async createDefaultMilestones(
    userId: string,
    taskId: string,
    taskTitle: string,
  ): Promise<Milestone[]> {
    const defaultMilestones = [
      {
        targetPoints: 50,
        rewardText: `First Steps: Complete ${taskTitle} 5 times!`,
        rewardType: RewardType.BADGE,
      },
      {
        targetPoints: 100,
        rewardText: `Getting Started: Earn 100 points in ${taskTitle}!`,
        rewardType: RewardType.BADGE,
      },
      {
        targetPoints: 250,
        rewardText: `Committed: Quarter milestone in ${taskTitle}!`,
        rewardType: RewardType.BADGE,
      },
      {
        targetPoints: 500,
        rewardText: `Halfway Hero: 500 points in ${taskTitle}!`,
        rewardType: RewardType.BADGE,
      },
      {
        targetPoints: 1000,
        rewardText: `Milestone Master: 1000 points in ${taskTitle}!`,
        rewardType: RewardType.TITLE,
      },
    ];

    const createdMilestones: Milestone[] = [];

    for (const milestoneData of defaultMilestones) {
      const existing = await this.milestoneModel.findOne({
        userId: new Types.ObjectId(userId),
        taskId: new Types.ObjectId(taskId),
        targetPoints: milestoneData.targetPoints,
      });

      if (!existing) {
        const milestone = await this.milestoneModel.create({
          userId: new Types.ObjectId(userId),
          taskId: new Types.ObjectId(taskId),
          ...milestoneData,
        });
        createdMilestones.push(milestone);
      }
    }

    return createdMilestones;
  }

  /**
   * Get milestone progress for a task
   */
  async getMilestoneProgress(
    userId: string,
    taskId: string,
    currentPoints: number,
  ): Promise<{
    milestones: Milestone[];
    nextMilestone: Milestone | null;
    pointsToNext: number;
    progressPercent: number;
  }> {
    const milestones = await this.milestoneModel
      .find({
        userId: new Types.ObjectId(userId),
        taskId: new Types.ObjectId(taskId),
      })
      .sort({ targetPoints: 1 })
      .exec();

    const nextMilestone = milestones.find((m) => !m.achieved) || null;
    const pointsToNext = nextMilestone
      ? Math.max(0, nextMilestone.targetPoints - currentPoints)
      : 0;

    const progressPercent = nextMilestone
      ? Math.min(100, (currentPoints / nextMilestone.targetPoints) * 100)
      : 100;

    return {
      milestones,
      nextMilestone,
      pointsToNext,
      progressPercent: Math.round(progressPercent * 100) / 100,
    };
  }

  /**
   * Get task details for milestone generation
   */
  async getTaskForMilestones(
    userId: string,
    taskId: string,
  ): Promise<{ title: string }> {
    const task = await this.tasksService.findOne(taskId, userId);
    return { title: task.title };
  }

  // ============ CRUD Operations ============

  async create(
    userId: string,
    createMilestoneDto: CreateMilestoneDto,
  ): Promise<Milestone> {
    // Verify task belongs to user
    await this.tasksService.findOne(createMilestoneDto.taskId, userId);

    const milestone = await this.milestoneModel.create({
      ...createMilestoneDto,
      userId: new Types.ObjectId(userId),
      taskId: new Types.ObjectId(createMilestoneDto.taskId),
    });

    return milestone;
  }

  async findAllByUser(userId: string): Promise<Milestone[]> {
    return this.milestoneModel
      .find({ userId: new Types.ObjectId(userId) })
      .populate('taskId')
      .exec();
  }

  async findByTask(userId: string, taskId: string): Promise<Milestone[]> {
    return this.milestoneModel
      .find({
        userId: new Types.ObjectId(userId),
        taskId: new Types.ObjectId(taskId),
      })
      .sort({ targetPoints: 1 })
      .exec();
  }

  async findOne(milestoneId: string, userId: string): Promise<Milestone> {
    const milestone = await this.milestoneModel.findById(milestoneId).exec();

    if (!milestone) {
      throw new NotFoundException('Milestone not found');
    }

    if (milestone.userId.toString() !== userId) {
      throw new ForbiddenException('You do not have access to this milestone');
    }

    return milestone;
  }

  async update(
    milestoneId: string,
    userId: string,
    updateMilestoneDto: UpdateMilestoneDto,
  ): Promise<Milestone> {
    await this.findOne(milestoneId, userId);

    const updatedMilestone = await this.milestoneModel
      .findByIdAndUpdate(milestoneId, updateMilestoneDto, { new: true })
      .exec();

    return updatedMilestone!;
  }

  async remove(
    milestoneId: string,
    userId: string,
  ): Promise<{ message: string }> {
    await this.findOne(milestoneId, userId);
    await this.milestoneModel.findByIdAndDelete(milestoneId).exec();
    return { message: 'Milestone deleted successfully' };
  }

  async getAchievedMilestones(userId: string): Promise<Milestone[]> {
    return this.milestoneModel
      .find({ userId: new Types.ObjectId(userId), achieved: true })
      .populate('taskId')
      .sort({ achievedAt: -1 })
      .exec();
  }

  async getPendingMilestones(userId: string): Promise<Milestone[]> {
    return this.milestoneModel
      .find({ userId: new Types.ObjectId(userId), achieved: false })
      .populate('taskId')
      .sort({ targetPoints: 1 })
      .exec();
  }
}
