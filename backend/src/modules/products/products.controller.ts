import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/auth/permissions.guard';
import { BusinessUnitCode, PERMISSIONS } from '../../common/constants/domain.constants';
import { CreateProductDto, RestockProductDto, UpdateProductDto } from './dto/product.dto';
import { ProductsService } from './products.service';

@ApiTags('Products & Tingi-Tingi Inventory')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get('units')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'List configured units of measure' })
  listUnits() {
    return this.productsService.listUnits();
  }

  @Get()
  @RequirePermissions(PERMISSIONS.SARI_SARI_READ)
  @ApiOperation({ summary: 'List products with ledger-derived current stock and low-stock flags' })
  @ApiQuery({ name: 'businessUnit', required: false, enum: BusinessUnitCode })
  @ApiQuery({ name: 'includeInactive', required: false, type: Boolean })
  listProducts(
    @Query('businessUnit') businessUnit?: BusinessUnitCode,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.productsService.listProducts({
      businessUnitCode: businessUnit,
      includeInactive: includeInactive === 'true',
    });
  }

  @Post()
  @RequirePermissions(PERMISSIONS.SARI_SARI_WRITE)
  @ApiOperation({ summary: 'Create a Sari-Sari product with explicit tingi-tingi unit conversion' })
  createProduct(@Body() dto: CreateProductDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.productsService.createProduct(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.SARI_SARI_WRITE)
  @ApiOperation({ summary: 'Update a product' })
  updateProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.productsService.updateProduct(id, dto, actor);
  }

  @Post(':id/restock')
  @RequirePermissions(PERMISSIONS.SARI_SARI_WRITE)
  @ApiOperation({
    summary: 'Receive stock in purchase units converted via the product conversion factor',
  })
  restock(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RestockProductDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.productsService.restockInPurchaseUnits(id, dto, actor);
  }
}
