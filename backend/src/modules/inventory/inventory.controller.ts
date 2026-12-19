import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/auth/permissions.guard';
import { BusinessUnitCode, PERMISSIONS } from '../../common/constants/domain.constants';
import { CreateInventoryAdjustmentDto } from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory Ledger & Alerts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('stock')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'View current stock derived from movement ledger and low-stock alerts' })
  @ApiQuery({ name: 'businessUnit', required: false, enum: BusinessUnitCode })
  @ApiQuery({ name: 'lowStockOnly', required: false, type: Boolean })
  getStock(
    @Query('businessUnit') businessUnit?: BusinessUnitCode,
    @Query('lowStockOnly') lowStockOnly?: string,
  ) {
    return this.inventoryService.getStockOverview({
      businessUnitCode: businessUnit,
      lowStockOnly: lowStockOnly === 'true',
    });
  }

  @Get('movements')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'List append-only inventory movement history ledger' })
  @ApiQuery({ name: 'inventoryItemId', required: false })
  @ApiQuery({ name: 'businessUnit', required: false, enum: BusinessUnitCode })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  listMovements(
    @Query('inventoryItemId') inventoryItemId?: string,
    @Query('businessUnit') businessUnit?: BusinessUnitCode,
    @Query('limit') limit?: string,
  ) {
    return this.inventoryService.listMovements({
      inventoryItemId,
      businessUnitCode: businessUnit,
      limit: limit ? Number(limit) : 100,
    });
  }

  @Post('adjustments')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({
    summary: 'Record an audited stock adjustment, spoilage, or production consumption',
  })
  recordAdjustment(
    @Body() dto: CreateInventoryAdjustmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventoryService.recordAdjustment(dto, actor);
  }
}
