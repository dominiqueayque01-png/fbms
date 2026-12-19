import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/auth/permissions.guard';
import { PERMISSIONS } from '../../common/constants/domain.constants';
import { BusinessUnitsService } from './business-units.service';

@ApiTags('Business Units')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('business-units')
export class BusinessUnitsController {
  constructor(private readonly businessUnitsService: BusinessUnitsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({
    summary: 'List business units and operating periods authorized for the current user',
  })
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.businessUnitsService.listAuthorizedBusinessUnits(user);
  }

  @Get('shared-cash-account')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'Return the single shared family cash pool account metadata' })
  getSharedCashAccount() {
    return this.businessUnitsService.getSharedCashAccount();
  }

  @Get(':code/operating-periods')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'List active operating periods for a business unit code' })
  listPeriods(@Param('code') code: string) {
    return this.businessUnitsService.listOperatingPeriodsByCode(code.toUpperCase());
  }
}
