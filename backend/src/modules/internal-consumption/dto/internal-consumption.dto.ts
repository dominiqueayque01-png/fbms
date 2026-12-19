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
} from 'class-validator';
import { InternalDestinationPurpose } from '../entities/internal-consumption.entity';

export class CreateInternalConsumptionDto {
  @ApiProperty()
  @IsUUID()
  inventoryItemId: string;

  @ApiProperty({ enum: InternalDestinationPurpose })
  @IsEnum(InternalDestinationPurpose)
  destinationPurpose: InternalDestinationPurpose;

  @ApiProperty({ example: 3, description: 'Quantity taken in base/selling units' })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  quantityBase: number;

  @ApiPropertyOptional({ example: '2026-12-18' })
  @IsOptional()
  @IsDateString()
  consumptionDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  responsibleStaffId?: string;

  @ApiPropertyOptional({ example: 'Ginisa mix used for Tanghalian gulay' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}
