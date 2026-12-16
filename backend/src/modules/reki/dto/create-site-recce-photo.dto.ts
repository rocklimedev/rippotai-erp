import { IsArray, IsInt, IsNumber, IsObject, IsOptional, IsString, Min, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class LayoutPoint {
  @IsNumber()
  @Min(0)
  x!: number;

  @IsNumber()
  @Min(0)
  y!: number;
}

class LayoutArrow {
  @IsObject()
  @ValidateNested()
  @Type(() => LayoutPoint)
  start!: LayoutPoint;

  @IsObject()
  @ValidateNested()
  @Type(() => LayoutPoint)
  end!: LayoutPoint;
}

class LayoutAnnotations {
  @IsString()
  originalUrl!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LayoutArrow)
  arrows!: LayoutArrow[];
}

export class CreateSiteReccePhotoDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  shot_number?: number;

  // ============================================================
  // LAYOUT
  // ============================================================

  @IsOptional()
  @IsString()
  layout_image_url?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => LayoutAnnotations)
  layout_annotations?: LayoutAnnotations;

  @IsOptional()
  @IsString()
  marking_image_url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  layout_file_name?: string;

  // ============================================================
  // PHOTO
  // ============================================================

  @IsOptional()
  @IsString()
  photo_url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  photo_file_name?: string;

  // ============================================================
  // CAMERA METADATA
  // ============================================================

  @IsOptional()
  @IsString()
  @MaxLength(255)
  standing_position?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  camera_direction?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
