export type UserRole = 'USER' | 'ADMIN';

export interface AdminStats {
  totals: {
    users: number;
    events: number;
    categories: number;
    attendances: number;
    upcomingEvents: number;
    newUsersWeek: number;
    newEventsWeek: number;
  };
  eventsByCategory: { name: string; count: number }[];
  eventsByMonth: { month: string; count: number }[];
  signupsByDay: { day: string; count: number }[];
  topEvents: {
    id: string;
    title: string;
    startDate: string;
    bannerUrl: string | null;
    category: string | null;
    attendees: number;
  }[];
  recentUsers: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: UserRole;
    createdAt: string;
  }[];
}

export interface AdminUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  isOwner: boolean;
  createdAt: string;
  eventsCount: number;
  attendancesCount: number;
}

export interface AdminUsersPage {
  content: AdminUser[];
  totalCount: number;
  pageCount: number;
  pageNumber: number;
  pageSize: number;
}
