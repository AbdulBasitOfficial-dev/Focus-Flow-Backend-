import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type TaskScoreDocument = TaskScore & Document;

@Schema({ timestamps: true })
export class TaskScore {
  @Prop({ type: Types.ObjectId, ref: 'FocusFlowUser', required: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Task', required: true })
  taskId: Types.ObjectId;

  @Prop({ default: 0 })
  totalPoints: number;

  @Prop({ default: 0 })
  weeklyPoints: number;

  @Prop({ default: 0 })
  monthlyPoints: number;

  @Prop({ type: Date, default: Date.now })
  lastUpdated: Date;
}

export const TaskScoreSchema = SchemaFactory.createForClass(TaskScore);

// Create compound index for efficient queries
TaskScoreSchema.index({ userId: 1, taskId: 1 }, { unique: true });
