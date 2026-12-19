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
import { BusinessUnitCode, PERMISSIONS } from '../../common/constants/domain.constants';
import { IdempotencyInterceptor } from '../../common/idempotency/idempotency.interceptor';
import {
  CreateDailySalesSummaryDto,
  CreateKarinderyaSaleDto,
  CreateSariSariSaleDto,
  RecordPaymentDto,
  VoidSaleDto,
} from './dto/sales.dto';
import { PaymentStatus } from './entities/sale.entity';
import { SalesService } from './sales.service';

@ApiTags('Sales & Payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Get('payment-methods')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'List active configurable payment methods' })
  listPaymentMethods() {
    return this.salesService.listPaymentMethods();
  }

  @Get('summary')
  @RequirePermissions(PERMISSIONS.REPORTS_READ)
  @ApiOperation({
    summary: 'Get separate business-unit sales vs collections summary and consolidated totals',
  })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  getSummary(@Query('startDate') startDate?: string, @Query('endDate') endDate?: string) {
    return this.salesService.getSalesSummary(startDate, endDate);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'List recorded sales with payment status and outstanding balance' })
  @ApiQuery({ name: 'businessUnit', required: false, enum: BusinessUnitCode })
  @ApiQuery({ name: 'businessDate', required: false })
  @ApiQuery({ name: 'paymentStatus', required: false, enum: PaymentStatus })
  listSales(
    @Query('businessUnit') businessUnit?: BusinessUnitCode,
    @Query('businessDate') businessDate?: string,
    @Query('paymentStatus') paymentStatus?: PaymentStatus,
  ) {
    return this.salesService.listSales({
      businessUnitCode: businessUnit,
      businessDate,
      paymentStatus,
    });
  }

  @Post('karinderya')
  @UseInterceptors(IdempotencyInterceptor)
  @RequirePermissions(PERMISSIONS.KARINDERYA_WRITE)
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOperation({ summary: 'Record a Karinderya sale with immutable menu price snapshots' })
  createKarinderyaSale(
    @Body() dto: CreateKarinderyaSaleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.salesService.createKarinderyaSale(dto, actor);
  }

  @Post('sari-sari')
  @UseInterceptors(IdempotencyInterceptor)
  @RequirePermissions(PERMISSIONS.SARI_SARI_WRITE)
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOperation({ summary: 'Record an itemized Sari-Sari Store sale and deduct product stock' })
  createSariSariSale(@Body() dto: CreateSariSariSaleDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.salesService.createSariSariSale(dto, actor);
  }

  @Get('sari-sari/daily-summaries')
  @RequirePermissions(PERMISSIONS.SARI_SARI_READ)
  @ApiOperation({ summary: 'List Sari-Sari Store daily sales summaries' })
  @ApiQuery({ name: 'businessDate', required: false })
  listDailySummaries(@Query('businessDate') businessDate?: string) {
    return this.salesService.listDailySummaries(businessDate);
  }

  @Post('sari-sari/daily-summary')
  @UseInterceptors(IdempotencyInterceptor)
  @RequirePermissions(PERMISSIONS.SARI_SARI_WRITE)
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOperation({
    summary:
      'Record a Sari-Sari Store daily sales summary (no stock deduction; double-counting guarded)',
  })
  createDailySummary(
    @Body() dto: CreateDailySalesSummaryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.salesService.createSariSariDailySummary(dto, actor);
  }

  @Post(':id/payments')
  @UseInterceptors(IdempotencyInterceptor)
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOperation({ summary: 'Record an additional payment against an unpaid/partially paid sale' })
  recordPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.salesService.recordAdditionalPayment(id, dto, actor);
  }

  @Post(':id/void')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({
    summary: 'Void a sale (auditable; reverses payments and restores product stock)',
  })
  voidSale(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidSaleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.salesService.voidSale(id, dto, actor);
  }
}
