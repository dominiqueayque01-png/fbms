import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SummaryReconciliationMode } from '../entities/daily-sales-summary.entity';

export class KarinderyaSaleItemDto {
  @ApiProperty()
  @IsUUID()
  menuItemServingId: string;

  @ApiProperty({ example: 2 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity: number;
}

export class CreateKarinderyaSaleDto {
  @ApiPropertyOptional({ description: 'Karinderya operating period ID (Breakfast or Tanghalian)' })
  @IsOptional()
  @IsUUID()
  operatingPeriodId?: string;

  @ApiPropertyOptional({ example: '2026-12-18' })
  @IsOptional()
  @IsDateString()
  businessDate?: string;

  @ApiProperty({ type: [KarinderyaSaleItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => KarinderyaSaleItemDto)
  items: KarinderyaSaleItemDto[];

  @ApiProperty({ example: 50, description: 'Amount received from customer (0 for unpaid)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amountReceived: number;

  @ApiPropertyOptional({ default: 'CASH' })
  @IsOptional()
  @IsString()
  paymentMethodCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customerReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  onBehalfOfStaffId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class SariSariSaleItemDto {
  @ApiProperty()
  @IsUUID()
  inventoryItemId: string;

  @ApiProperty({ example: 8, description: 'Quantity in selling/base units (e.g., 8 sachets)' })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity: number;
}

export class CreateSariSariSaleDto {
  @ApiPropertyOptional({ example: '2026-12-18' })
  @IsOptional()
  @IsDateString()
  businessDate?: string;

  @ApiProperty({ type: [SariSariSaleItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SariSariSaleItemDto)
  items: SariSariSaleItemDto[];

  @ApiProperty({ example: 56 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amountReceived: number;

  @ApiPropertyOptional({ default: 'CASH' })
  @IsOptional()
  @IsString()
  paymentMethodCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customerReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class CreateDailySalesSummaryDto {
  @ApiProperty({ example: '2026-12-18' })
  @IsDateString()
  businessDate: string;

  @ApiProperty({
    enum: SummaryReconciliationMode,
    default: SummaryReconciliationMode.SUMMARY_ONLY_DAY,
  })
  @IsEnum(SummaryReconciliationMode)
  reconciliationMode: SummaryReconciliationMode;

  @ApiProperty({ example: 850 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  totalSalesAmount: number;

  @ApiProperty({ example: 800 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  totalCollectionsAmount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class RecordPaymentDto {
  @ApiProperty({ example: 20 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ default: 'CASH' })
  @IsOptional()
  @IsString()
  paymentMethodCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class VoidSaleDto {
  @ApiProperty({ example: 'Wrong serving entered' })
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason: string;
}
