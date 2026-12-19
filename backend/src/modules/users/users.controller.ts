import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/auth/permissions.guard';
import { PERMISSIONS } from '../../common/constants/domain.constants';
import {
  ChangePasswordDto,
  CreateStaffAssignmentDto,
  CreateUserDto,
  UpdateStaffAssignmentDto,
  UpdateUserDto,
} from './dto/user.dto';
import { UsersService } from './users.service';

@ApiTags('Users & Staff Assignments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.USERS_READ)
  @ApiOperation({ summary: 'List all application users (passwords never returned)' })
  listUsers() {
    return this.usersService.listUsers();
  }

  @Get('roles')
  @RequirePermissions(PERMISSIONS.USERS_READ)
  @ApiOperation({ summary: 'List available RBAC roles' })
  listRoles() {
    return this.usersService.listRoles();
  }

  @Post()
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  @ApiOperation({ summary: 'Create a new user account (Administrator only)' })
  createUser(@Body() dto: CreateUserDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.usersService.createUser(dto, actor);
  }

  @Patch('me/password')
  @ApiOperation({ summary: 'Change the currently authenticated user password' })
  changeOwnPassword(@Body() dto: ChangePasswordDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.usersService.changePassword(actor.id, dto, actor, true);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  @ApiOperation({ summary: 'Update user details, status, roles, or business-unit access' })
  updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.updateUser(id, dto, actor);
  }

  @Patch(':id/password')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  @ApiOperation({ summary: 'Reset a user password (Administrator only)' })
  resetUserPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangePasswordDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.changePassword(id, dto, actor, false);
  }

  @Get('staff-assignments')
  @RequirePermissions(PERMISSIONS.BUSINESS_UNITS_READ)
  @ApiOperation({
    summary: 'List family operational responsibilities (independent of login roles)',
  })
  listStaffAssignments() {
    return this.usersService.listStaffAssignments();
  }

  @Post('staff-assignments')
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @ApiOperation({ summary: 'Create a staff operational assignment' })
  createStaffAssignment(
    @Body() dto: CreateStaffAssignmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.createStaffAssignment(dto, actor);
  }

  @Patch('staff-assignments/:id')
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @ApiOperation({ summary: 'Update a staff operational assignment' })
  updateStaffAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffAssignmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.updateStaffAssignment(id, dto, actor);
  }
}
