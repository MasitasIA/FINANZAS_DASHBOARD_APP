import { api } from "@/lib/api";
import type {
  AnnualReport,
  ApiResponse,
  Currency,
  MonthlyReport,
  SystemStats,
} from "@/types";

export const reportsService = {
  monthly: async (
    year: number,
    month: number,
    currency: Currency = "ARS",
  ): Promise<ApiResponse<MonthlyReport>> => {
    return api.get<ApiResponse<MonthlyReport>>(
      `/reports/monthly?year=${year}&month=${month}&currency=${currency}`,
    );
  },

  annual: async (
    year: number,
    currency: Currency = "ARS",
  ): Promise<ApiResponse<AnnualReport>> => {
    return api.get<ApiResponse<AnnualReport>>(
      `/reports/annual?year=${year}&currency=${currency}`,
    );
  },

  stats: async (): Promise<ApiResponse<SystemStats>> => {
    return api.get<ApiResponse<SystemStats>>("/stats");
  },
};

export const statsService = {
  get: () => reportsService.stats(),
};

