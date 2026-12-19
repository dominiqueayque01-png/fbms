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
import { AllocationScope, BusinessUnitCode } from '../../../common/constants/domain.constants';

export class PurchaseItemInputDto {
  @ApiProperty()
  @IsUUID()
  inventoryItemId: string;

  @ApiProperty({ example: 2, description: 'Quantity in purchase units (e.g., 2 boxes or 5 kg)' })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  purchaseQuantity: number;

  @ApiProperty({ example: 120, description: 'Cost per purchase unit (₱)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitCost: number;
}

export class CreatePurchaseDto {
  @ApiProperty({ enum: AllocationScope, default: AllocationScope.BUSINESS_UNIT })
  @IsEnum(AllocationScope)
  allocationScope: AllocationScope;

  @ApiPropertyOptional({
    enum: BusinessUnitCode,
    description: 'Required when allocationScope=BUSINESS_UNIT',
  })
  @IsOptional()
  @IsEnum(BusinessUnitCode)
  businessUnitCode?: BusinessUnitCode;

  @ApiPropertyOptional({ example: '2026-12-18' })
  @IsOptional()
  @IsDateString()
  purchaseDate?: string;

  @ApiPropertyOptional({ example: 'Balintawak Market' })
  @IsOptional()
  @IsString()
  @MaxLength(140)
  supplierName?: string;

  @ApiProperty({ type: [PurchaseItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PurchaseItemInputDto)
  items: PurchaseItemInputDto[];

  @ApiPropertyOptional({ description: 'Amount paid immediately (defaults to full total)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amountPaid?: number;

  @ApiPropertyOptional({ default: 'CASH' })
  @IsOptional()
  @IsString()
  paymentMethodCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  receiptReference?: string;

  @ApiPropertyOptional({ example: 'Groceries good for 2 days' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class VoidPurchaseDto {
  @ApiProperty({ example: 'Duplicate entry' })
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason: string;
}
