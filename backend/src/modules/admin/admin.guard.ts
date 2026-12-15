import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { AdminService } from './admin.service';

/** Must run after AuthGuard: relies on `request.user`. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly adminService: AdminService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.user || !this.adminService.isAdmin(request.user)) {
      throw new ForbiddenException('Admin access required');
    }
    return true;
  }
}
