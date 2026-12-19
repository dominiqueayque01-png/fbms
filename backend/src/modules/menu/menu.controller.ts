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
  CreateMenuItemDto,
  ResetMenuAvailabilityDto,
  UpdateMenuItemDto,
  UpdateServingPriceDto,
} from './dto/menu.dto';
import { MenuAvailabilityPeriod } from './entities/menu-item.entity';
import { MenuService } from './menu.service';

@ApiTags('Karinderya Menu')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('menu')
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @Get('categories')
  @RequirePermissions(PERMISSIONS.KARINDERYA_READ)
  @ApiOperation({ summary: 'List Karinderya menu categories' })
  listCategories() {
    return this.menuService.listCategories();
  }

  @Get('items')
  @RequirePermissions(PERMISSIONS.KARINDERYA_READ)
  @ApiOperation({ summary: 'List Karinderya menu items and their fixed serving prices' })
  @ApiQuery({ name: 'period', required: false, enum: MenuAvailabilityPeriod })
  @ApiQuery({ name: 'includeInactive', required: false, type: Boolean })
  @ApiQuery({ name: 'todayOnly', required: false, type: Boolean })
  listItems(
    @Query('period') period?: MenuAvailabilityPeriod,
    @Query('includeInactive') includeInactive?: string,
    @Query('todayOnly') todayOnly?: string,
  ) {
    return this.menuService.listItems({
      period,
      includeInactive: includeInactive === 'true',
      todayOnly: todayOnly === 'true',
    });
  }

  @Post('items')
  @RequirePermissions(PERMISSIONS.KARINDERYA_WRITE)
  @ApiOperation({ summary: 'Add a new Karinderya menu item with explicit serving prices' })
  createItem(@Body() dto: CreateMenuItemDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.menuService.createItem(dto, actor);
  }

  @Patch('items/availability/reset')
  @RequirePermissions(PERMISSIONS.KARINDERYA_WRITE)
  @ApiOperation({
    summary: "Set all Karinderya dishes available or unavailable for today's menu",
  })
  resetTodayAvailability(
    @Body() body: ResetMenuAvailabilityDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.menuService.setAllAvailability(body.isActive, actor);
  }

  @Patch('items/:id')
  @RequirePermissions(PERMISSIONS.KARINDERYA_WRITE)
  @ApiOperation({ summary: 'Update a Karinderya menu item' })
  updateItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMenuItemDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.menuService.updateItem(id, dto, actor);
  }

  @Delete('items/:id')
  @RequirePermissions(PERMISSIONS.KARINDERYA_WRITE)
  @ApiOperation({ summary: 'Delete a Karinderya menu item (preserves historical sale snapshots)' })
  deleteItem(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.menuService.deleteItem(id, actor);
  }

  @Patch('servings/:servingId/price')
  @RequirePermissions(PERMISSIONS.KARINDERYA_WRITE)
  @ApiOperation({ summary: 'Update a menu serving price (preserves historical sale snapshots)' })
  updateServingPrice(
    @Param('servingId', ParseUUIDPipe) servingId: string,
    @Body() dto: UpdateServingPriceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.menuService.updateServingPrice(servingId, dto, actor);
  }
}
