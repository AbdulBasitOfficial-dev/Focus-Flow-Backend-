import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Notification,
  NotificationDocument,
  NotificationType,
} from './schemas/notification.schema';

export interface CreateNotificationDto {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  icon?: string;
  data?: Record<string, any>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectModel(Notification.name)
    private notificationModel: Model<NotificationDocument>,
  ) {}

  /**
   * Create a new notification
   */
  async create(dto: CreateNotificationDto): Promise<Notification> {
    const notification = await this.notificationModel.create({
      userId: new Types.ObjectId(dto.userId),
      type: dto.type,
      title: dto.title,
      message: dto.message,
      icon: dto.icon,
      data: dto.data,
    });

    this.logger.log(`Notification created: ${dto.type} for user ${dto.userId}`);
    return notification;
  }

  /**
   * Create notification for milestone unlock
   */
  async notifyMilestoneUnlocked(
    userId: string,
    milestoneName: string,
    taskTitle: string,
    points: number,
  ): Promise<Notification> {
    return this.create({
      userId,
      type: NotificationType.MILESTONE_UNLOCKED,
      title: '🎯 Milestone Unlocked!',
      message: `Congratulations! You've achieved "${milestoneName}" in ${taskTitle}!`,
      icon: '🎯',
      data: { milestoneName, taskTitle, points },
    });
  }

  /**
   * Create notification for title unlock
   */
  async notifyTitleUnlocked(
    userId: string,
    titleName: string,
    titleIcon: string,
    previousTitle?: string,
  ): Promise<Notification> {
    return this.create({
      userId,
      type: NotificationType.TITLE_UNLOCKED,
      title: `${titleIcon} New Title Unlocked!`,
      message: `You've earned the "${titleName}" title${previousTitle ? ` (was ${previousTitle})` : ''}!`,
      icon: titleIcon,
      data: { titleName, previousTitle },
    });
  }

  /**
   * Create notification for streak broken
   */
  async notifyStreakBroken(
    userId: string,
    taskTitle: string,
    previousStreak: number,
  ): Promise<Notification> {
    return this.create({
      userId,
      type: NotificationType.STREAK_BROKEN,
      title: '💔 Streak Broken',
      message: `Your ${previousStreak}-day streak for "${taskTitle}" has been broken. Start fresh today!`,
      icon: '💔',
      data: { taskTitle, previousStreak },
    });
  }

  /**
   * Create notification for streak milestone
   */
  async notifyStreakMilestone(
    userId: string,
    taskTitle: string,
    streakDays: number,
  ): Promise<Notification> {
    const milestoneIcon =
      streakDays >= 30 ? '🔥' : streakDays >= 7 ? '⚡' : '✨';
    return this.create({
      userId,
      type: NotificationType.STREAK_MILESTONE,
      title: `${milestoneIcon} Streak Milestone!`,
      message: `Amazing! You've maintained a ${streakDays}-day streak for "${taskTitle}"!`,
      icon: milestoneIcon,
      data: { taskTitle, streakDays },
    });
  }

  /**
   * Create notification for reward achieved
   */
  async notifyRewardAchieved(
    userId: string,
    rewardName: string,
    rewardType: string,
  ): Promise<Notification> {
    return this.create({
      userId,
      type: NotificationType.REWARD_ACHIEVED,
      title: '🏆 Reward Achieved!',
      message: `You've earned a new reward: ${rewardName}!`,
      icon: '🏆',
      data: { rewardName, rewardType },
    });
  }

  /**
   * Create notification for penalty applied
   */
  async notifyPenaltyApplied(
    userId: string,
    taskTitle: string,
    penaltyPoints: number,
  ): Promise<Notification> {
    return this.create({
      userId,
      type: NotificationType.PENALTY_APPLIED,
      title: '⚠️ Penalty Applied',
      message: `You missed "${taskTitle}" and lost ${penaltyPoints} points.`,
      icon: '⚠️',
      data: { taskTitle, penaltyPoints },
    });
  }

  /**
   * Get all notifications for a user
   */
  async findAllByUser(
    userId: string,
    limit: number = 50,
    unreadOnly: boolean = false,
  ): Promise<Notification[]> {
    const query: any = { userId: new Types.ObjectId(userId) };
    if (unreadOnly) {
      query.isRead = false;
    }

    return this.notificationModel
      .find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .exec();
  }

  /**
   * Get unread count for a user
   */
  async getUnreadCount(userId: string): Promise<number> {
    return this.notificationModel.countDocuments({
      userId: new Types.ObjectId(userId),
      isRead: false,
    });
  }

  /**
   * Mark a notification as read
   */
  async markAsRead(
    notificationId: string,
    userId: string,
  ): Promise<Notification> {
    const notification = await this.notificationModel
      .findById(notificationId)
      .exec();

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    if (notification.userId.toString() !== userId) {
      throw new NotFoundException('Notification not found');
    }

    const updated = await this.notificationModel
      .findByIdAndUpdate(notificationId, { isRead: true }, { new: true })
      .exec();

    return updated!;
  }

  /**
   * Mark all notifications as read for a user
   */
  async markAllAsRead(userId: string): Promise<{ modifiedCount: number }> {
    const result = await this.notificationModel.updateMany(
      { userId: new Types.ObjectId(userId), isRead: false },
      { isRead: true },
    );

    return { modifiedCount: result.modifiedCount };
  }

  /**
   * Delete old notifications (older than X days)
   */
  async cleanupOldNotifications(
    daysOld: number = 30,
  ): Promise<{ deletedCount: number }> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const result = await this.notificationModel.deleteMany({
      createdAt: { $lt: cutoffDate },
      isRead: true,
    });

    this.logger.log(`Cleaned up ${result.deletedCount} old notifications`);
    return { deletedCount: result.deletedCount };
  }
}
