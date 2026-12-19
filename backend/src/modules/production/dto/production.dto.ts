import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ProductionAdjustmentType } from '../entities/production-adjustment.entity';

export class CreateProductionBatchDto {
  @ApiProperty({ example: 'Lumpiang shanghai' })
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  productLabel: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  menuItemId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  operatingPeriodId?: string;

  @ApiPropertyOptional({ example: '2026-12-18' })
  @IsOptional()
  @IsDateString()
  businessDate?: string;

  @ApiProperty({ example: 250 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantityProduced: number;

  @ApiProperty({ example: 'pc', description: 'Explicit unit code (e.g., pc, batch, L)' })
  @IsString()
  unitCode: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}

export class CreateProductionAdjustmentDto {
  @ApiProperty({ enum: ProductionAdjustmentType })
  @IsEnum(ProductionAdjustmentType)
  adjustmentType: ProductionAdjustmentType;

  @ApiProperty({ example: 20 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity: number;

  @ApiPropertyOptional({ example: 'Unsold pieces eaten by family' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
