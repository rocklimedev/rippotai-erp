import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ShortcutsDto {
  @IsArray()
  @ArrayMaxSize(300)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(256, { each: true })
  @Matches(
    /^(?:current-project|last-(?:document|drawing|page)|\/[a-zA-Z0-9_-][a-zA-Z0-9_/?=&-]*)$/,
    {
      each: true,
    },
  )
  ids: string[];
}

export class ShortcutProjectDto {
  @Matches(
    /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{1,36})$/i,
  )
  id: string;

  @IsString()
  @MinLength(1)
  @MaxLength(512)
  label: string;
}

export class ShortcutVisitDto {
  @IsIn(['page', 'document', 'drawing'])
  kind: 'page' | 'document' | 'drawing';

  @MaxLength(1024)
  @Matches(
    /^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/?(?:\?(?:view|id|documentId|docId|projectId|plannerId|checklistId|deal|tab)=[a-z0-9_-]+(?:&(?:view|id|documentId|docId|projectId|plannerId|checklistId|deal|tab)=[a-z0-9_-]+)*)?$/i,
  )
  to: string;

  @IsString()
  @MinLength(1)
  @MaxLength(512)
  label: string;
}
