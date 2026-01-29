import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum LogStatus {
  COMPLETED = 'completed',
  MISSED = 'missed',
  SKIPPED = 'skipped',
}

export type DailyLogDocument = DailyLog & Document;

@Schema({ timestamps: true })
export class DailyLog {
  @Prop({ type: Types.ObjectId, ref: 'FocusFlowUser', required: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Task', required: true })
  taskId: Types.ObjectId;

  @Prop({ required: true })
  date: string; // YYYY-MM-DD format

  @Prop({ enum: LogStatus, required: true })
  status: LogStatus;

  @Prop({ default: 0 })
  pointsEarned: number;

  @Prop({ type: Date })
  completedAt: Date;
}

export const DailyLogSchema = SchemaFactory.createForClass(DailyLog);

// Create compound index for efficient queries
DailyLogSchema.index({ userId: 1, taskId: 1, date: 1 }, { unique: true });
