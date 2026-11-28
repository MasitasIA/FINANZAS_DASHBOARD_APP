import { api } from "@/lib/api";
import type { ApiResponse, Budget, SetBudgetPayload, Currency } from "@/types";

export const budgetsService = {
  list: (
    currency?: Currency,
    month?: number,
    year?: number,
  ): Promise<ApiResponse<Budget[]>> => {
    const params = new URLSearchParams();
    if (currency) params.set("currency", currency);
    if (month) params.set("month", String(month));
    if (year) params.set("year", String(year));
    const qs = params.toString();
    return api.get<ApiResponse<Budget[]>>(`/budgets${qs ? `?${qs}` : ""}`);
  },

  set: (data: SetBudgetPayload): Promise<ApiResponse<Budget>> => {
    return api.put<ApiResponse<Budget>>("/budgets", data);
  },

  delete: (id: string): Promise<ApiResponse<null>> => {
    return api.delete<ApiResponse<null>>(`/budgets/${id}`);
  },
};

