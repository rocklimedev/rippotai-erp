import { IsOptional, IsString, MaxLength } from 'class-validator';

export class WorkspaceTransitionDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
