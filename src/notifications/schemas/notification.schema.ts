import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum NotificationType {
  MILESTONE_UNLOCKED = 'milestone_unlocked',
  TITLE_UNLOCKED = 'title_unlocked',
  STREAK_BROKEN = 'streak_broken',
  STREAK_MILESTONE = 'streak_milestone',
  REWARD_ACHIEVED = 'reward_achieved',
  PENALTY_APPLIED = 'penalty_applied',
  SYSTEM = 'system',
}

export type NotificationDocument = Notification & Document;

@Schema({ timestamps: true })
export class Notification {
  @Prop({
    type: Types.ObjectId,
    ref: 'FocusFlowUser',
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({ enum: NotificationType, required: true })
  type: NotificationType;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  message: string;

  @Prop()
  icon: string;

  @Prop({ type: Object })
  data: Record<string, any>;

  @Prop({ default: false, index: true })
  isRead: boolean;

  @Prop({ type: Date, default: Date.now })
  createdAt: Date;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);

// Compound index for efficient queries
NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
