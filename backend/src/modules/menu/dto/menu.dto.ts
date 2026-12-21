import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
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
import { MenuAvailabilityPeriod } from '../entities/menu-item.entity';

export class CreateServingDto {
  @ApiProperty({ example: 'Regular / one order' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  servingName: string;

  @ApiProperty({ example: 25 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

export class CreateMenuItemDto {
  @ApiProperty()
  @IsUUID()
  categoryId: string;

  @ApiProperty({ example: 'Arroz Caldo' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiProperty({ enum: MenuAvailabilityPeriod, default: MenuAvailabilityPeriod.BREAKFAST })
  @IsEnum(MenuAvailabilityPeriod)
  availabilityPeriod: MenuAvailabilityPeriod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: [CreateServingDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateServingDto)
  servings: CreateServingDto[];

  @ApiPropertyOptional({ default: true, description: "Add to today's menu immediately" })
  @IsOptional()
  @IsBoolean()
  availableToday?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Always display every day (e.g., Palamig)' })
  @IsOptional()
  @IsBoolean()
  isEverydayItem?: boolean;

  @ApiPropertyOptional({ description: 'Dish photo URL or compressed data URL' })
  @IsOptional()
  @IsString()
  @MaxLength(600000)
  imageUrl?: string | null;
}

export class UpdateMenuItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ enum: MenuAvailabilityPeriod })
  @IsOptional()
  @IsEnum(MenuAvailabilityPeriod)
  availabilityPeriod?: MenuAvailabilityPeriod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: "Set true to include on today's menu, false to remove" })
  @IsOptional()
  @IsBoolean()
  availableToday?: boolean;

  @ApiPropertyOptional({ description: 'Always display every day (e.g., Palamig, Lumpiang shanghai)' })
  @IsOptional()
  @IsBoolean()
  isEverydayItem?: boolean;

  @ApiPropertyOptional({ description: 'Dish photo URL or compressed data URL' })
  @IsOptional()
  @IsString()
  @MaxLength(600000)
  imageUrl?: string | null;
}

export class UpdateServingPriceDto {
  @ApiProperty({ example: 30 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  newPrice: number;

  @ApiPropertyOptional({ example: 'Ingredient cost adjustment' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ResetMenuAvailabilityDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  isActive: boolean;
}
