import { api } from "@/lib/api";
import type { Account, ApiResponse, PaginatedResponse } from "@/types";

export const accountsService = {
  list: async (): Promise<PaginatedResponse<Account>> => {
    return api.get<PaginatedResponse<Account>>("/accounts");
  },

  get: async (id: string): Promise<ApiResponse<Account>> => {
    return api.get<ApiResponse<Account>>(`/accounts/${id}`);
  },

  create: async (
    data: Omit<Account, "id" | "createdAt" | "updatedAt">
  ): Promise<ApiResponse<Account>> => {
    return api.post<ApiResponse<Account>>("/accounts", data);
  },

  update: async (
    id: string,
    data: Partial<Omit<Account, "id" | "createdAt" | "updatedAt">>
  ): Promise<ApiResponse<Account>> => {
    return api.patch<ApiResponse<Account>>(`/accounts/${id}`, data);
  },

  delete: async (id: string): Promise<ApiResponse<null>> => {
    return api.delete<ApiResponse<null>>(`/accounts/${id}`);
  },
};

export { shareService } from "./share.service";
