import { apiClient } from "./client";
import type {
  AdminStats,
  AdminUsersPage,
  GlobalResponse,
  UserRole,
} from "../../types";

function unwrap<T>(res: { data: GlobalResponse<T> }): T {
  if (!res.data.data) throw new Error("Empty response");
  return res.data.data;
}

export const adminService = {
  isAdmin: async (): Promise<boolean> => {
    const res = await apiClient.get<GlobalResponse<{ isAdmin: boolean }>>("/admin/me");
    return unwrap(res).isAdmin;
  },

  getStats: async (): Promise<AdminStats> =>
    unwrap(await apiClient.get<GlobalResponse<AdminStats>>("/admin/stats")),

  getUsers: async (params: {
    search?: string;
    pageNumber: number;
    pageSize: number;
  }): Promise<AdminUsersPage> =>
    unwrap(
      await apiClient.get<GlobalResponse<AdminUsersPage>>("/admin/users", {
        params,
      }),
    ),

  setRole: async (id: string, role: UserRole): Promise<void> => {
    await apiClient.patch(`/admin/users/${id}/role`, { role });
  },

  deleteUser: async (id: string): Promise<void> => {
    await apiClient.delete(`/admin/users/${id}`);
  },
};
