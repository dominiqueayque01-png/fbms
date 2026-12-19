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
import { CreatePurchaseDto, VoidPurchaseDto } from './dto/purchase.dto';
import { PurchasesService } from './purchases.service';

@ApiTags('Purchases')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('purchases')
export class PurchasesController {
  constructor(private readonly purchasesService: PurchasesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'List purchases for Karinderya, Sari-Sari Store, or Shared use' })
  @ApiQuery({ name: 'businessUnit', required: false, enum: BusinessUnitCode })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  list(
    @Query('businessUnit') businessUnit?: BusinessUnitCode,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.purchasesService.listPurchases({
      businessUnitCode: businessUnit,
      startDate,
      endDate,
    });
  }

  @Post()
  @UseInterceptors(IdempotencyInterceptor)
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOperation({
    summary: 'Record a multi-item purchase and add stock once via conversion factor',
  })
  create(@Body() dto: CreatePurchaseDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.purchasesService.createPurchase(dto, actor);
  }

  @Post(':id/void')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'Void a purchase and reverse its stock receipt movements' })
  voidPurchase(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidPurchaseDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.purchasesService.voidPurchase(id, dto, actor);
  }
}
