import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateGroceryListItemDto {
  @ApiProperty({ example: 'Baboy' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @ApiProperty({ example: 500 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  budgetAmount!: number;

  @ApiPropertyOptional({ example: 'Pang-adobo at sinigang' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Keep this ingredient in the list after copying/printing the receipt',
  })
  @IsOptional()
  @IsBoolean()
  isAlwaysInList?: boolean;
}

export class UpdateGroceryListItemDto {
  @ApiPropertyOptional({ example: 'Baboy' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional({ example: 600 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  budgetAmount?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isBought?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isAlwaysInList?: boolean;

  @ApiPropertyOptional({ example: 'Fresh liempo' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string | null;
}

export class CompleteGroceryTripDto {
  @ApiPropertyOptional({ example: 150, description: 'Balintawak roundtrip fare (Pamasahe)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  fareAmount?: number;

  @ApiPropertyOptional({ example: 'PDF', enum: ['PDF', 'COPY_TEXT'] })
  @IsOptional()
  @IsIn(['PDF', 'COPY_TEXT'])
  outputType?: 'PDF' | 'COPY_TEXT';
}
