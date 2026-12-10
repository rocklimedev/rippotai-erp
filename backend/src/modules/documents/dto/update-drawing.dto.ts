import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  IsISO8601,
  IsObject,
  IsOptional,
  IsUUID,
  Matches,
  ValidateNested,
} from 'class-validator';
import { CreateDrawingDto } from './create-drawing.dto';

class RevisionIssueDateDto {
  @IsUUID()
  revisionId: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  issueDate: string;
}

export class UpdateDrawingDto extends PartialType(CreateDrawingDto) {
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RevisionIssueDateDto)
  revisionIssueDate?: RevisionIssueDateDto;
}
