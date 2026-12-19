import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { BusinessUnitCode } from '../../../common/constants/domain.constants';
import { InventoryItemKind } from '../entities/inventory-item.entity';

export class CreateProductDto {
  @ApiProperty({ enum: BusinessUnitCode, default: BusinessUnitCode.SARI_SARI_STORE })
  @IsEnum(BusinessUnitCode)
  businessUnitCode: BusinessUnitCode;

  @ApiPropertyOptional({ enum: InventoryItemKind, default: InventoryItemKind.MERCHANDISE })
  @IsOptional()
  @IsEnum(InventoryItemKind)
  itemKind?: InventoryItemKind;

  @ApiProperty({ example: 'Shampoo Sachet' })
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  name: string;

  @ApiPropertyOptional({ example: 'Personal Care' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @ApiProperty({ example: 'sachet', description: 'Selling/base unit code' })
  @IsString()
  baseUnitCode: string;

  @ApiProperty({ example: 'box', description: 'Wholesale purchase unit code' })
  @IsString()
  purchaseUnitCode: string;

  @ApiProperty({ example: 24, description: 'Number of selling/base units per 1 purchase unit' })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  conversionFactor: number;

  @ApiProperty({ example: 120 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  purchaseCost: number;

  @ApiProperty({ example: 7 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  sellingPrice: number;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  reorderLevel?: number;

  @ApiPropertyOptional({ example: '2027-06-30' })
  @IsOptional()
  @IsDateString()
  expiryDate?: string | null;
}

export class UpdateProductDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  conversionFactor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  purchaseCost?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  sellingPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  reorderLevel?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiryDate?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class RestockProductDto {
  @ApiProperty({ example: 1, description: 'Quantity in purchase units (e.g., 1 box)' })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  purchaseQuantity: number;

  @ApiPropertyOptional({ example: 'Bought 1 box (24 sachets)' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}
