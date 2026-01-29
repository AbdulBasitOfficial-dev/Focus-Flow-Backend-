import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type TitleDocument = Title & Document;

@Schema({ timestamps: true })
export class Title {
  @Prop({ required: true, unique: true, trim: true })
  name: string;

  @Prop({ required: true })
  minPoints: number;

  @Prop({ trim: true })
  icon: string;

  @Prop({ trim: true })
  description: string;
}

export const TitleSchema = SchemaFactory.createForClass(Title);

// Index for efficient point-based queries
TitleSchema.index({ minPoints: 1 });
