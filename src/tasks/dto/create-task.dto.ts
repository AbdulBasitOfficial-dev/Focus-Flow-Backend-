import {
  IsString,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsOptional,
  Min,
  Max,
} from 'class-validator';
import { TaskFrequency } from '../schemas/task.schema';

export class CreateTaskDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TaskFrequency)
  frequency?: TaskFrequency;

  @IsNumber()
  @Min(1)
  @Max(5)
  difficulty: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  rewardPoints?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  penaltyPoints?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
