import {
  Body,
  Controller,
  Delete,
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
import { PERMISSIONS } from '../../common/constants/domain.constants';
import {
  CompleteGroceryTripDto,
  CreateGroceryListItemDto,
  UpdateGroceryListItemDto,
} from './dto/grocery-list.dto';
import { GroceryListService } from './grocery-list.service';

@ApiTags('Balintawak Grocery List')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('grocery-list')
export class GroceryListController {
  constructor(private readonly groceryListService: GroceryListService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'Get Balintawak grocery list and automatic budget totals' })
  list() {
    return this.groceryListService.list();
  }

  @Post()
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'Add an ingredient and budget to the Balintawak grocery list' })
  create(@Body() dto: CreateGroceryListItemDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.groceryListService.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'Update ingredient name, budget, or bought status' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGroceryListItemDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.groceryListService.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'Remove an item from the Balintawak grocery list' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.groceryListService.remove(id, actor);
  }

  @Post('clear-bought')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'Remove all bought items from the grocery list' })
  clearBought(@CurrentUser() actor: AuthenticatedUser) {
    return this.groceryListService.clearBought(actor);
  }

  @Post('uncheck-all')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'Uncheck all bought items to reuse the grocery list for the next trip' })
  uncheckAll(@CurrentUser() actor: AuthenticatedUser) {
    return this.groceryListService.uncheckAll(actor);
  }

  @Post('complete-trip')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({
    summary:
      'Save the current grocery list as an invoice for today and clear one-time items while keeping Always-in-List staples',
  })
  completeTrip(@Body() dto: CompleteGroceryTripDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.groceryListService.completeTrip(dto, actor);
  }

  @Get('history')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'List saved Balintawak grocery invoices by date' })
  @ApiQuery({ name: 'date', required: false, description: 'Filter by Manila date (YYYY-MM-DD)' })
  listHistory(@Query('date') date?: string) {
    return this.groceryListService.listHistory(date);
  }

  @Delete('history/:id')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({ summary: 'Delete a saved grocery invoice from history' })
  deleteHistory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.groceryListService.deleteHistoryInvoice(id, actor);
  }
}
