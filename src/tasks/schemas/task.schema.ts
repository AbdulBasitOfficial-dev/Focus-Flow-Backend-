import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum TaskFrequency {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  CUSTOM = 'custom',
}

export type TaskDocument = Task & Document;

@Schema({ timestamps: true })
export class Task {
  @Prop({ type: Types.ObjectId, ref: 'FocusFlowUser', required: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ trim: true })
  description: string;

  @Prop({ enum: TaskFrequency, default: TaskFrequency.DAILY })
  frequency: TaskFrequency;

  @Prop({ required: true, min: 1, max: 5 })
  difficulty: number;

  @Prop({ required: true, default: 10 })
  rewardPoints: number;

  @Prop({ required: true, default: 5 })
  penaltyPoints: number;

  @Prop({ default: true })
  isActive: boolean;
}

export const TaskSchema = SchemaFactory.createForClass(Task);

// Compound index for efficient user task queries
TaskSchema.index({ userId: 1, isActive: 1 });
