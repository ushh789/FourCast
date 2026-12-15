import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '../../lib/api/adminService';
import { useAuth } from '../useAuth';
import type { UserRole } from '../../types';

export const adminKeys = {
  all: ['admin'] as const,
  me: () => [...adminKeys.all, 'me'] as const,
  stats: () => [...adminKeys.all, 'stats'] as const,
  users: (params: object) => [...adminKeys.all, 'users', params] as const,
};

export function useIsAdmin() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: adminKeys.me(),
    queryFn: adminService.isAdmin,
    enabled: isAuthenticated,
    staleTime: 1000 * 60 * 5,
    retry: false,
  });
}

export function useAdminStats(enabled = true) {
  return useQuery({
    queryKey: adminKeys.stats(),
    queryFn: adminService.getStats,
    enabled,
    staleTime: 1000 * 30,
  });
}

export function useAdminUsers(params: {
  search?: string;
  pageNumber: number;
  pageSize: number;
}) {
  return useQuery({
    queryKey: adminKeys.users(params),
    queryFn: () => adminService.getUsers(params),
    placeholderData: (prev) => prev,
  });
}

export function useSetUserRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: UserRole }) =>
      adminService.setRole(id, role),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.all }),
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminService.deleteUser(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.all }),
  });
}
