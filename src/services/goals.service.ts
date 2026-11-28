import { api } from "@/lib/api";
import type {
  ApiResponse,
  GoalContributionPayload,
  GoalWithdrawPayload,
  PaginatedResponse,
  SavingsGoal,
  Transaction,
} from "@/types";

export const goalsService = {
  list: async (): Promise<PaginatedResponse<SavingsGoal>> => {
    return api.get<PaginatedResponse<SavingsGoal>>("/goals");
  },

  get: async (id: string): Promise<ApiResponse<SavingsGoal>> => {
    return api.get<ApiResponse<SavingsGoal>>(`/goals/${id}`);
  },

  create: async (
    data: Omit<SavingsGoal, "id" | "createdAt" | "updatedAt">
  ): Promise<ApiResponse<SavingsGoal>> => {
    return api.post<ApiResponse<SavingsGoal>>("/goals", data);
  },

  update: async (
    id: string,
    data: Partial<Omit<SavingsGoal, "id" | "createdAt" | "updatedAt">>
  ): Promise<ApiResponse<SavingsGoal>> => {
    return api.patch<ApiResponse<SavingsGoal>>(`/goals/${id}`, data);
  },

  delete: async (id: string): Promise<ApiResponse<null>> => {
    return api.delete<ApiResponse<null>>(`/goals/${id}`);
  },

  contribute: async (
    id: string,
    payload: GoalContributionPayload
  ): Promise<ApiResponse<{ goal: SavingsGoal; transaction: Transaction }>> => {
    return api.post<ApiResponse<{ goal: SavingsGoal; transaction: Transaction }>>(
      `/goals/${id}/contribute`,
      payload
    );
  },

  withdraw: async (
    id: string,
    payload: GoalWithdrawPayload
  ): Promise<ApiResponse<{ goal: SavingsGoal; transaction: Transaction }>> => {
    return api.post<ApiResponse<{ goal: SavingsGoal; transaction: Transaction }>>(
      `/goals/${id}/withdraw`,
      payload
    );
  },
};

export { reportsService, statsService } from "./reports.service";
