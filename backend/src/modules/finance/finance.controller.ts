import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/auth/permissions.guard';
import { PERMISSIONS } from '../../common/constants/domain.constants';
import { IdempotencyInterceptor } from '../../common/idempotency/idempotency.interceptor';
import {
  CompleteDailyClosingDto,
  CreateBillDto,
  CreateExpenseDto,
  SetOpeningBalanceDto,
} from './dto/finance.dto';
import { FinanceService } from './finance.service';

@ApiTags('Shared Cash Pool, Expenses, Bills & Closing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('cash/summary')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  @ApiOperation({
    summary: 'Get single shared cash pool balance, earmarked funds, and working capital',
  })
  getCashSummary() {
    return this.financeService.getSharedCashSummary();
  }

  @Post('cash/opening-balance')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  @ApiOperation({ summary: 'Record opening shared cash pool balance' })
  setOpeningBalance(@Body() dto: SetOpeningBalanceDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.financeService.setOpeningBalance(dto, actor);
  }

  @Get('expenses')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  @ApiOperation({ summary: 'List business-specific and shared expenses' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  listExpenses(@Query('startDate') startDate?: string, @Query('endDate') endDate?: string) {
    return this.financeService.listExpenses(startDate, endDate);
  }

  @Post('expenses')
  @UseInterceptors(IdempotencyInterceptor)
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOperation({ summary: 'Record an expense (deducts shared cash pool if paid)' })
  createExpense(@Body() dto: CreateExpenseDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.financeService.createExpense(dto, actor);
  }

  @Get('bills')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  @ApiOperation({ summary: 'List configurable bills register' })
  listBills() {
    return this.financeService.listBills();
  }

  @Post('bills')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  @ApiOperation({ summary: 'Add a configurable bill to the bills register' })
  createBill(@Body() dto: CreateBillDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.financeService.createBill(dto, actor);
  }

  @Post('bills/:id/pay')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  @ApiOperation({ summary: 'Mark a bill as paid and deduct from the shared cash pool' })
  payBill(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.financeService.payBill(id, actor);
  }

  @Get('closings')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  @ApiOperation({ summary: 'List daily cash closings and fund allocations' })
  listClosings() {
    return this.financeService.listClosings();
  }

  @Post('closings')
  @UseInterceptors(IdempotencyInterceptor)
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOperation({
    summary:
      'Complete daily cash closing, record savings/grocery/bill earmarks, and carry forward working capital',
  })
  completeClosing(@Body() dto: CompleteDailyClosingDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.financeService.completeDailyClosing(dto, actor);
  }
}
