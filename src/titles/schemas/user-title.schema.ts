import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type UserTitleDocument = UserTitle & Document;

@Schema({ timestamps: true })
export class UserTitle {
  @Prop({ type: Types.ObjectId, ref: 'FocusFlowUser', required: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Title', required: true })
  titleId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Task' })
  taskId?: Types.ObjectId; // Optional: specific task that earned this title

  @Prop({ required: true })
  titleName: string;

  @Prop({ required: true })
  pointsAtAward: number;

  @Prop({ type: Date, default: Date.now })
  awardedAt: Date;

  @Prop({ default: false })
  isActive: boolean; // Currently displayed title

  @Prop()
  icon: string;
}

export const UserTitleSchema = SchemaFactory.createForClass(UserTitle);

// Compound index for efficient queries
UserTitleSchema.index({ userId: 1, titleId: 1 }, { unique: true });
UserTitleSchema.index({ userId: 1, isActive: 1 });
