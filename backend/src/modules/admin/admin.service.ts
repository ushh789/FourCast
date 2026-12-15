import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, UserRole } from '../../../generated/prisma';
import { DatabaseService } from '../database/database.service';
import { UserEntity } from '../user/user.entity';

const MONTHS_BACK = 5;
const MONTHS_FORWARD = 6;
const SIGNUP_DAYS = 14;

@Injectable()
export class AdminService {
  private readonly ownerEmails: Set<string>;

  constructor(
    private readonly db: DatabaseService,
    configService: ConfigService,
  ) {
    this.ownerEmails = new Set(
      (configService.get<string>('ADMIN_EMAILS') ?? '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    );
  }

  /** Owner emails (from ADMIN_EMAILS) are always admins and cannot be demoted. */
  isOwner(email: string) {
    return this.ownerEmails.has(email.toLowerCase());
  }

  isAdmin(user: Pick<UserEntity, 'email' | 'role'>) {
    return user.role === UserRole.ADMIN || this.isOwner(user.email);
  }

  async getStats() {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - MONTHS_BACK, 1),
    );
    const monthEnd = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + MONTHS_FORWARD + 1, 1),
    );
    const signupFrom = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() - (SIGNUP_DAYS - 1),
      ),
    );

    const [
      users,
      events,
      categories,
      attendances,
      upcomingEvents,
      newUsersWeek,
      newEventsWeek,
      byCategory,
      allCategories,
      monthRows,
      signupRows,
      topEvents,
      recentUsers,
    ] = await Promise.all([
      this.db.user.count(),
      this.db.event.count(),
      this.db.category.count(),
      this.db.attendance.count(),
      this.db.event.count({ where: { startDate: { gte: now } } }),
      this.db.user.count({ where: { createdAt: { gte: weekAgo } } }),
      this.db.event.count({ where: { createdAt: { gte: weekAgo } } }),
      this.db.event.groupBy({ by: ['categoryId'], _count: { _all: true } }),
      this.db.category.findMany({ select: { id: true, name: true } }),
      this.db.$queryRaw<{ month: string; count: bigint }[]>(Prisma.sql`
        SELECT to_char(date_trunc('month', start_date), 'YYYY-MM') AS month,
               COUNT(*) AS count
        FROM events
        WHERE start_date >= ${monthStart} AND start_date < ${monthEnd}
        GROUP BY 1`),
      this.db.$queryRaw<{ day: string; count: bigint }[]>(Prisma.sql`
        SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day,
               COUNT(*) AS count
        FROM users
        WHERE created_at >= ${signupFrom}
        GROUP BY 1`),
      this.db.event.findMany({
        orderBy: { attendances: { _count: 'desc' } },
        take: 5,
        select: {
          id: true,
          title: true,
          startDate: true,
          bannerUrl: true,
          category: { select: { name: true } },
          _count: { select: { attendances: true } },
        },
      }),
      this.db.user.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          role: true,
          createdAt: true,
        },
      }),
    ]);

    const categoryNames = new Map(allCategories.map((c) => [c.id, c.name]));
    const eventsByCategory = byCategory
      .map((row) => ({
        name: row.categoryId
          ? (categoryNames.get(row.categoryId) ?? 'Unknown')
          : 'Uncategorized',
        count: row._count._all,
      }))
      .sort((a, b) => b.count - a.count);

    const monthCounts = new Map(
      monthRows.map((r) => [r.month, Number(r.count)]),
    );
    const eventsByMonth: { month: string; count: number }[] = [];
    for (let i = -MONTHS_BACK; i <= MONTHS_FORWARD; i++) {
      const d = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1),
      );
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      eventsByMonth.push({ month: key, count: monthCounts.get(key) ?? 0 });
    }

    const signupCounts = new Map(
      signupRows.map((r) => [r.day, Number(r.count)]),
    );
    const signupsByDay: { day: string; count: number }[] = [];
    for (let i = SIGNUP_DAYS - 1; i >= 0; i--) {
      const d = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i),
      );
      const key = d.toISOString().slice(0, 10);
      signupsByDay.push({ day: key, count: signupCounts.get(key) ?? 0 });
    }

    return {
      totals: {
        users,
        events,
        categories,
        attendances,
        upcomingEvents,
        newUsersWeek,
        newEventsWeek,
      },
      eventsByCategory,
      eventsByMonth,
      signupsByDay,
      topEvents: topEvents.map((e) => ({
        id: e.id,
        title: e.title,
        startDate: e.startDate,
        bannerUrl: e.bannerUrl,
        category: e.category?.name ?? null,
        attendees: e._count.attendances,
      })),
      recentUsers: recentUsers.map((u) => ({
        ...u,
        role: this.isOwner(u.email) ? UserRole.ADMIN : u.role,
      })),
    };
  }

  async findUsers(params: {
    search?: string;
    pageNumber: number;
    pageSize: number;
  }) {
    const { search, pageNumber, pageSize } = params;
    const where: Prisma.UserWhereInput = search
      ? {
          OR: [
            { email: { contains: search, mode: 'insensitive' } },
            { firstName: { contains: search, mode: 'insensitive' } },
            { lastName: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [rows, totalCount] = await Promise.all([
      this.db.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (pageNumber - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          role: true,
          createdAt: true,
          _count: { select: { createdEvents: true, Attendances: true } },
        },
      }),
      this.db.user.count({ where }),
    ]);

    return {
      content: rows.map(({ _count, ...u }) => ({
        ...u,
        role: this.isOwner(u.email) ? UserRole.ADMIN : u.role,
        isOwner: this.isOwner(u.email),
        eventsCount: _count.createdEvents,
        attendancesCount: _count.Attendances,
      })),
      totalCount,
      pageCount: Math.max(1, Math.ceil(totalCount / pageSize)),
      pageNumber,
      pageSize,
    };
  }

  async setRole(actor: UserEntity, userId: string, role: UserRole) {
    const target = await this.db.user.findUnique({ where: { id: userId } });
    if (!target) throw new NotFoundException('User not found');
    if (target.id === actor.id) {
      throw new BadRequestException('You cannot change your own role');
    }
    if (this.isOwner(target.email)) {
      throw new ForbiddenException('The role of an owner cannot be changed');
    }
    return this.db.user.update({ where: { id: userId }, data: { role } });
  }

  async deleteUser(actor: UserEntity, userId: string) {
    const target = await this.db.user.findUnique({ where: { id: userId } });
    if (!target) throw new NotFoundException('User not found');
    if (target.id === actor.id) {
      throw new BadRequestException('You cannot delete your own account here');
    }
    if (this.isOwner(target.email)) {
      throw new ForbiddenException('An owner account cannot be deleted');
    }
    return this.db.user.delete({ where: { id: userId } });
  }
}
