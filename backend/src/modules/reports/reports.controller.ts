import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/auth/decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/auth/permissions.guard';
import { BusinessUnitCode, PERMISSIONS } from '../../common/constants/domain.constants';
import { ReportsService } from './reports.service';

@ApiTags('Reports & Consolidated Overview')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('dashboard')
  @RequirePermissions(PERMISSIONS.REPORTS_READ)
  @ApiOperation({ summary: 'Consolidated & business-specific dashboard metrics for a date range' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  getDashboard(@Query('startDate') startDate?: string, @Query('endDate') endDate?: string) {
    return this.reportsService.getDashboardOverview(startDate, endDate);
  }

  @Get('sales-by-item')
  @RequirePermissions(PERMISSIONS.REPORTS_READ)
  @ApiOperation({ summary: 'Sales breakdown by menu item/serving and sari-sari product' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'businessUnit', required: false, enum: BusinessUnitCode })
  getSalesByItem(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('businessUnit') businessUnit?: BusinessUnitCode,
  ) {
    return this.reportsService.getSalesByItem(startDate, endDate, businessUnit);
  }

  @Get('partial-payments')
  @RequirePermissions(PERMISSIONS.REPORTS_READ)
  @ApiOperation({ summary: 'List all unpaid and partially paid sales with remaining balances' })
  getPartialPayments() {
    return this.reportsService.getPartialPaymentsReport();
  }

  @Get('production-summary')
  @RequirePermissions(PERMISSIONS.REPORTS_READ)
  @ApiOperation({ summary: 'Food production, remaining quantities, family consumption & spoilage' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  getProductionSummary(@Query('startDate') startDate?: string, @Query('endDate') endDate?: string) {
    return this.reportsService.getProductionSummary(startDate, endDate);
  }

  @Get('financial-performance')
  @RequirePermissions(PERMISSIONS.REPORTS_READ)
  @ApiOperation({
    summary:
      'Separate business-specific performance, shared unallocated costs, and consolidated cash overview',
  })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  getFinancialPerformance(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.reportsService.getFinancialPerformance(startDate, endDate);
  }
}
