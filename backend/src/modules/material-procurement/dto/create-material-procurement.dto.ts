import {
  ArrayMaxSize,
  ArrayUnique,
  Matches,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { Type } from 'class-transformer';

import { MaterialProcurementStatus } from '../models/material-procurement.model';

// ============================================================
// SHEET (material type tab)
// ============================================================

export class MaterialProcurementSheetDto {
  @IsString()
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  type?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  customFields?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(33)
  @IsString({ each: true })
  @MaxLength(20, { each: true })
  columnOrder?: string[];
}

// ============================================================
// MATERIAL PROCUREMENT ITEM
// ============================================================

export class CreateMaterialProcurementItemDto {
  // ----------------------------------------------------------
  // SERIAL NUMBER
  // ----------------------------------------------------------

  @IsNumber()
  @Min(1)
  serialNo: number;

  // ----------------------------------------------------------
  // MATERIAL MASTER
  // ----------------------------------------------------------

  @IsOptional()
  @IsUUID()
  materialId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  brand?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  imageUrl?: string;

  // ----------------------------------------------------------
  // LOCATION / AREA
  // ----------------------------------------------------------

  @IsOptional()
  @IsString()
  area?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sheetName?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  customValues?: string[];

  // ----------------------------------------------------------
  // MEASUREMENTS
  // ----------------------------------------------------------

  @IsOptional()
  @IsNumber()
  @Min(0)
  wallArea?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  floorArea?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  ceilingArea?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalArea?: number;

  @IsOptional()
  @IsBoolean()
  isTotalAreaManual?: boolean;

  // ----------------------------------------------------------
  // QUANTITY
  // ----------------------------------------------------------

  @IsNumber()
  @Min(0)
  quantity: number;

  // ----------------------------------------------------------
  // PRICE
  // ----------------------------------------------------------

  @IsNumber()
  @Min(0)
  price: number;

  // ----------------------------------------------------------
  // AMOUNT
  // ----------------------------------------------------------

  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;
}

// ============================================================
// MATERIAL PROCUREMENT
// ============================================================

export class ProcurementSheetSettingDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  sheetName: string;

  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(35)
  @IsString({ each: true })
  @Matches(/^(serialNo|area|location|material|imageUrl|brand|name|code|wallArea|floorArea|ceilingArea|totalArea|quantity|price|amount|custom-(?:[0-9]|1[0-9]))$/, { each: true })
  hiddenFields: string[];
}

export class CreateMaterialProcurementDto {
  @IsOptional()
  @IsArray()
  @ArrayUnique((entry) => entry?.sheetName)
  @ValidateNested({ each: true })
  @Type(() => ProcurementSheetSettingDto)
  sheetSettings?: ProcurementSheetSettingDto[];


  // ----------------------------------------------------------
  // PROJECT
  // ----------------------------------------------------------

  @IsUUID()
  projectId: string;

  // ----------------------------------------------------------
  // STATUS
  // ----------------------------------------------------------

  @IsOptional()
  @IsEnum(MaterialProcurementStatus)
  status?: MaterialProcurementStatus;

  // ----------------------------------------------------------
  // REMARKS
  // ----------------------------------------------------------

  @IsOptional()
  @IsString()
  remarks?: string;

  // ----------------------------------------------------------
  // SHEETS (material types, in order)
  // ----------------------------------------------------------

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MaterialProcurementSheetDto)
  sheets?: MaterialProcurementSheetDto[];

  // ----------------------------------------------------------
  // ITEMS
  // ----------------------------------------------------------

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateMaterialProcurementItemDto)
  items: CreateMaterialProcurementItemDto[];
}
