import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/auth/permissions.guard';
import { PERMISSIONS } from '../../common/constants/domain.constants';
import { CreateProductionAdjustmentDto, CreateProductionBatchDto } from './dto/production.dto';
import { ProductionService } from './production.service';

@ApiTags('Food Production & Batches')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('production')
export class ProductionController {
  constructor(private readonly productionService: ProductionService) {}

  @Get('batches')
  @RequirePermissions(PERMISSIONS.KARINDERYA_READ)
  @ApiOperation({ summary: 'List food production batches with live remaining balances' })
  @ApiQuery({ name: 'businessDate', required: false })
  listBatches(@Query('businessDate') businessDate?: string) {
    return this.productionService.listBatches(businessDate);
  }

  @Post('batches')
  @RequirePermissions(PERMISSIONS.KARINDERYA_WRITE)
  @ApiOperation({ summary: 'Record a food production batch (e.g., Lumpiang Shanghai or Palamig)' })
  createBatch(@Body() dto: CreateProductionBatchDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.productionService.createBatch(dto, actor);
  }

  @Post('batches/:id/adjustments')
  @RequirePermissions(PERMISSIONS.KARINDERYA_WRITE)
  @ApiOperation({
    summary: 'Record sold, family consumption, spoiled, or other deduction on a batch',
  })
  recordAdjustment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateProductionAdjustmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.productionService.recordAdjustment(id, dto, actor);
  }
}
