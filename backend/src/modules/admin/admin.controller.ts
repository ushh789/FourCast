import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import * as Joi from 'joi';
import { ApiAuth, ResponseMessage, UserDetails } from '../../decorators';
import { AuthGuard } from '../../guards/user.guard';
import { ValidationPipe } from '../../pipes/validation.pipe';
import { uuidSchema } from '../../schemas/uuid.schema';
import { UserEntity } from '../user/user.entity';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import { UserRole } from '../../../generated/prisma';

const usersQuerySchema = Joi.object({
  search: Joi.string().max(100).allow('').optional(),
  pageNumber: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(10),
});

const roleSchema = Joi.object({
  role: Joi.string()
    .valid(...Object.values(UserRole))
    .required(),
});

@ApiTags('Admin')
@ApiAuth()
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  /** Any authenticated user may ask; used by the client to show the admin link. */
  @Get('me')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Check whether the current user is an admin' })
  @ResponseMessage('Admin status retrieved successfully')
  me(@UserDetails() user: UserEntity) {
    return { isAdmin: this.adminService.isAdmin(user) };
  }

  @Get('stats')
  @UseGuards(AuthGuard, AdminGuard)
  @ApiOperation({ summary: 'Platform statistics for the admin dashboard' })
  @ResponseMessage('Statistics retrieved successfully')
  getStats() {
    return this.adminService.getStats();
  }

  @Get('users')
  @UseGuards(AuthGuard, AdminGuard)
  @ApiOperation({ summary: 'List users with their activity' })
  @ResponseMessage('Users retrieved successfully')
  getUsers(
    @Query(new ValidationPipe(usersQuerySchema))
    query: {
      search?: string;
      pageNumber: number;
      pageSize: number;
    },
  ) {
    return this.adminService.findUsers(query);
  }

  @Patch('users/:id/role')
  @UseGuards(AuthGuard, AdminGuard)
  @ApiOperation({ summary: 'Change the role of a user' })
  @ResponseMessage('User role updated successfully')
  setRole(
    @UserDetails() actor: UserEntity,
    @Param('id', new ValidationPipe(uuidSchema)) userId: string,
    @Body(new ValidationPipe(roleSchema)) body: { role: UserRole },
  ) {
    return this.adminService.setRole(actor, userId, body.role);
  }

  @Delete('users/:id')
  @UseGuards(AuthGuard, AdminGuard)
  @ApiOperation({ summary: 'Delete a user with all their data' })
  @ResponseMessage('User deleted successfully')
  deleteUser(
    @UserDetails() actor: UserEntity,
    @Param('id', new ValidationPipe(uuidSchema)) userId: string,
  ) {
    return this.adminService.deleteUser(actor, userId);
  }
}
