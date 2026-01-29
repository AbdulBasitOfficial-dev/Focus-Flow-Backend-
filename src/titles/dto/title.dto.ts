import { IsString, IsNumber, IsOptional, Min } from 'class-validator';

export class CreateTitleDto {
  @IsString()
  name: string;

  @IsNumber()
  @Min(0)
  minPoints: number;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateTitleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minPoints?: number;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsString()
  description?: string;
}
