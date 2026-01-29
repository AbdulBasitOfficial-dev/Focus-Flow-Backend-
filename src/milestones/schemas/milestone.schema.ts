import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum RewardType {
  BADGE = 'badge',
  TITLE = 'title',
  BONUS_POINTS = 'bonus_points',
  CUSTOM = 'custom',
}

export type MilestoneDocument = Milestone & Document;

@Schema({ timestamps: true })
export class Milestone {
  @Prop({ type: Types.ObjectId, ref: 'FocusFlowUser', required: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Task', required: true })
  taskId: Types.ObjectId;

  @Prop({ required: true })
  targetPoints: number;

  @Prop({ required: true, trim: true })
  rewardText: string;

  @Prop({ enum: RewardType, default: RewardType.BADGE })
  rewardType: RewardType;

  @Prop({ default: false })
  achieved: boolean;

  @Prop({ type: Date })
  achievedAt: Date;
}

export const MilestoneSchema = SchemaFactory.createForClass(Milestone);
