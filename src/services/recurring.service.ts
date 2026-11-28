import { api } from "@/lib/api";
import type {
  ApiResponse,
  PaginatedResponse,
  RecurringApplyPayload,
  RecurringExpense,
  RecurringProcessResult,
  UserSettings,
  UserSettingsPatch,
} from "@/types";

export const recurringExpensesService = {
  list: async () => {
    return api.get<PaginatedResponse<RecurringExpense>>("/recurring-expenses");
  },

  create: async (
    payload: Omit<RecurringExpense, "id" | "createdAt" | "updatedAt">,
  ) => {
    return api.post<ApiResponse<RecurringExpense>>("/recurring-expenses", payload);
  },

  update: async (
    id: string,
    payload: Partial<Omit<RecurringExpense, "id" | "createdAt" | "updatedAt">>,
  ) => {
    return api.patch<ApiResponse<RecurringExpense>>(
      `/recurring-expenses/${id}`,
      payload,
    );
  },

  remove: async (id: string) => {
    return api.delete<ApiResponse<null>>(`/recurring-expenses/${id}`);
  },

  pay: async (id: string, payload?: RecurringApplyPayload) => {
    return api.post<ApiResponse<RecurringExpense>>(
      `/recurring-expenses/${id}/pay`,
      payload ?? {},
    );
  },

  skip: async (id: string) => {
    return api.post<ApiResponse<RecurringExpense>>(
      `/recurring-expenses/${id}/skip`,
      {},
    );
  },

  getSettings: async () => {
    return api.get<ApiResponse<UserSettings>>("/user-settings");
  },

  updateSettings: async (patch: UserSettingsPatch) => {
    return api.put<ApiResponse<UserSettings>>("/user-settings", patch);
  },

  processDue: async (payload?: { localDate?: string; localTime?: string }) => {
    return api.post<ApiResponse<RecurringProcessResult>>(
      "/recurring-expenses/process-due",
      payload ?? {},
    );
  },
};

