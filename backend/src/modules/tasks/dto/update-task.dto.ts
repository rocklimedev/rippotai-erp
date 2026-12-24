import { Type } from 'class-transformer';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsDateString,
  IsUUID,
  Min,
  MaxLength,
  IsBoolean,
} from 'class-validator';
import { TaskPriority, TaskStatus } from './create-task.dto';

export class UpdateTaskDto {
  @IsOptional()
  @IsBoolean()
  is_architect_site_visit?: boolean;

  @IsOptional()
  @IsBoolean()
  is_crucial?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  crucial_reason?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsUUID()
  project_id?: string | null;

  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @IsOptional()
  @IsDateString()
  due_date?: string | null;

  @IsOptional()
  @IsString()
  due_bucket?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  order_index?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  workload_estimate_hours?: number;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsUUID()
  assigned_to?: string | null;

  @IsOptional()
  @IsDateString()
  start_date?: string | null;
}
