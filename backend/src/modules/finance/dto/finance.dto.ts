import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AllocationScope, BusinessUnitCode } from '../../../common/constants/domain.constants';
import { ExpensePaymentStatus } from '../entities/expense.entity';

export class CreateExpenseDto {
  @ApiProperty({ enum: AllocationScope, default: AllocationScope.BUSINESS_UNIT })
  @IsEnum(AllocationScope)
  allocationScope: AllocationScope;

  @ApiPropertyOptional({ enum: BusinessUnitCode })
  @IsOptional()
  @IsEnum(BusinessUnitCode)
  businessUnitCode?: BusinessUnitCode;

  @ApiPropertyOptional({ example: '2026-12-18' })
  @IsOptional()
  @IsDateString()
  expenseDate?: string;

  @ApiProperty({ example: 'Gas / LPG' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  category: string;

  @ApiProperty({ example: '11kg LPG refill for Karinderya stove' })
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  description: string;

  @ApiProperty({ example: 950 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ enum: ExpensePaymentStatus, default: ExpensePaymentStatus.PAID })
  @IsOptional()
  @IsEnum(ExpensePaymentStatus)
  paymentStatus?: ExpensePaymentStatus;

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

export class CreateBillDto {
  @ApiProperty({ enum: AllocationScope, default: AllocationScope.SHARED })
  @IsEnum(AllocationScope)
  allocationScope: AllocationScope;

  @ApiPropertyOptional({ enum: BusinessUnitCode })
  @IsOptional()
  @IsEnum(BusinessUnitCode)
  businessUnitCode?: BusinessUnitCode;

  @ApiProperty({ example: 'Electricity' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  billName: string;

  @ApiProperty({ example: 2500 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ example: '2026-12-25' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class SetOpeningBalanceDto {
  @ApiProperty({ example: 5000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ example: 'Initial opening cash pool balance' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class CompleteDailyClosingDto {
  @ApiPropertyOptional({ example: '2026-12-18' })
  @IsOptional()
  @IsDateString()
  closingDate?: string;

  @ApiProperty({ example: 6200, description: 'Actual physical counted cash in shared pool' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  countedCashBalance: number;

  @ApiPropertyOptional({ example: 'Exact match' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  discrepancyExplanation?: string;

  @ApiProperty({
    example: 1000,
    description: 'Flexible savings allocation (suggested target ₱1,000/day)',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  savingsAllocated: number;

  @ApiProperty({ example: 2000, description: 'Money earmarked for next grocery purchase' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  groceryAllocated: number;

  @ApiProperty({ example: 500, description: 'Money earmarked for monthly bills' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  billsAllocated: number;
}
