import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BusinessUnitCode, RoleCode } from '../../../common/constants/domain.constants';

export class BusinessUnitAccessDto {
  @ApiProperty({ enum: BusinessUnitCode })
  @IsEnum(BusinessUnitCode)
  businessUnitCode: BusinessUnitCode;

  @ApiProperty({ default: true })
  @IsBoolean()
  canRead: boolean;

  @ApiProperty({ default: false })
  @IsBoolean()
  canWrite: boolean;
}

export class CreateUserDto {
  @ApiProperty({ example: 'sister' })
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message: 'Username may only contain letters, numbers, dots, underscores, and hyphens.',
  })
  username: string;

  @ApiProperty({ example: 'Ate Maria' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @ApiProperty({ enum: RoleCode, isArray: true, example: [RoleCode.STAFF] })
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(RoleCode, { each: true })
  roles: RoleCode[];

  @ApiPropertyOptional({ type: [BusinessUnitAccessDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BusinessUnitAccessDto)
  businessUnitAccess?: BusinessUnitAccessDto[];
}

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Ate Maria' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ enum: RoleCode, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(RoleCode, { each: true })
  roles?: RoleCode[];

  @ApiPropertyOptional({ type: [BusinessUnitAccessDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BusinessUnitAccessDto)
  businessUnitAccess?: BusinessUnitAccessDto[];
}

export class ChangePasswordDto {
  @ApiPropertyOptional({ description: 'Required when changing your own password' })
  @IsOptional()
  @IsString()
  currentPassword?: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword: string;
}

export class CreateStaffAssignmentDto {
  @ApiPropertyOptional({ description: 'Optional linked application user ID' })
  @IsOptional()
  @IsUUID()
  userId?: string | null;

  @ApiProperty({ example: 'Mother' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName: string;

  @ApiPropertyOptional({ enum: BusinessUnitCode })
  @IsOptional()
  @IsEnum(BusinessUnitCode)
  businessUnitCode?: BusinessUnitCode | null;

  @ApiProperty({ example: 'Cooks breakfast and lunch; primarily handles Tanghalian sales' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  responsibility: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}

export class UpdateStaffAssignmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName?: string;

  @ApiPropertyOptional({ enum: BusinessUnitCode })
  @IsOptional()
  @IsEnum(BusinessUnitCode)
  businessUnitCode?: BusinessUnitCode | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  responsibility?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
