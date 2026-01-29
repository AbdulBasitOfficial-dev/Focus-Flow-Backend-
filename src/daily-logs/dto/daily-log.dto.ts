import {
  IsString,
  IsEnum,
  IsMongoId,
  IsOptional,
  Matches,
} from 'class-validator';
import { LogStatus } from '../schemas/daily-log.schema';

export class CreateDailyLogDto {
  @IsMongoId()
  taskId: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date must be in YYYY-MM-DD format',
  })
  date: string;

  @IsEnum(LogStatus)
  status: LogStatus;
}

export class UpdateDailyLogDto {
  @IsOptional()
  @IsEnum(LogStatus)
  status?: LogStatus;
}

export class CompleteTaskDto {
  @IsMongoId()
  taskId: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date must be in YYYY-MM-DD format',
  })
  date: string;
}
