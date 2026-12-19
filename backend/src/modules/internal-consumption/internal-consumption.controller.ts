import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/auth/permissions.guard';
import { PERMISSIONS } from '../../common/constants/domain.constants';
import { CreateInternalConsumptionDto } from './dto/internal-consumption.dto';
import { InternalConsumptionService } from './internal-consumption.service';

@ApiTags('Internal Consumption & Transfers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('internal-consumptions')
export class InternalConsumptionController {
  constructor(private readonly icService: InternalConsumptionService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'List internal consumptions and business-to-business transfers' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  list(@Query('startDate') startDate?: string, @Query('endDate') endDate?: string) {
    return this.icService.list(startDate, endDate);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({
    summary: 'Record internal consumption or transfer (deducts stock; never creates a sale)',
  })
  record(@Body() dto: CreateInternalConsumptionDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.icService.record(dto, actor);
  }
}
