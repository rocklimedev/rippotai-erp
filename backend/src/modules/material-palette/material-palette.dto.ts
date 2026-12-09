import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const paletteImageKey =
  /^(?:private-documents-(?:nas-)?[0-9a-f-]{36}\.(?:jpeg|jpg|png|gif|webp))?$/;

class PaletteMaterialDto {
  @IsString() @MaxLength(255) @Matches(/\S/) name: string;
  @IsOptional() @IsString() @MaxLength(100) placement?: string;
  @IsOptional() @IsString() @MaxLength(150) brand?: string;
  @IsOptional() @IsString() @MaxLength(80) code?: string;
  @IsOptional() @IsString() @MaxLength(40) area?: string;
  @IsOptional() @IsString() @MaxLength(40) quantity?: string;
  @IsOptional() @IsString() @MaxLength(40) price?: string;
  @IsOptional() @IsString() @Matches(paletteImageKey) materialImage?: string;
  @IsOptional() @IsString() @Matches(paletteImageKey) locationImage?: string;
}

class PaletteSpaceDto {
  @IsString() @MaxLength(70) @Matches(/\S/) name: string;
  @IsArray()
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => PaletteMaterialDto)
  materials: PaletteMaterialDto[];
}

export class SaveMaterialPaletteDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => PaletteSpaceDto)
  spaces: PaletteSpaceDto[];
}
