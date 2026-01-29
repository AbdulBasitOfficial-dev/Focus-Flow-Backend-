import {
  IsString,
  IsNumber,
  IsOptional,
  IsEnum,
  IsMongoId,
  Min,
} from 'class-validator';
import { RewardType } from '../schemas/milestone.schema';

export class CreateMilestoneDto {
  @IsMongoId()
  taskId: string;

  @IsNumber()
  @Min(1)
  targetPoints: number;

  @IsString()
  rewardText: string;

  @IsOptional()
  @IsEnum(RewardType)
  rewardType?: RewardType;
}

export class UpdateMilestoneDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  targetPoints?: number;

  @IsOptional()
  @IsString()
  rewardText?: string;

  @IsOptional()
  @IsEnum(RewardType)
  rewardType?: RewardType;
}
