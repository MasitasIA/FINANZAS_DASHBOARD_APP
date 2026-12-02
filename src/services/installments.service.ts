import { api } from "@/lib/api";
import type {
  ApiResponse,
  CreditCardInstallment,
  CreateInstallmentPayload,
  PrepayInstallmentPayload,
  PrepayInstallmentResponse,
} from "@/types";

export const installmentsService = {
  list: (accountId?: string): Promise<ApiResponse<CreditCardInstallment[]>> => {
    const qs = accountId ? `?accountId=${encodeURIComponent(accountId)}` : "";
    return api.get<ApiResponse<CreditCardInstallment[]>>(`/installments${qs}`);
  },

  create: (
    data: CreateInstallmentPayload,
  ): Promise<ApiResponse<CreditCardInstallment>> => {
    return api.post<ApiResponse<CreditCardInstallment>>("/installments", data);
  },

  prepay: (
    id: string,
    data: PrepayInstallmentPayload,
  ): Promise<ApiResponse<PrepayInstallmentResponse>> => {
    return api.post<ApiResponse<PrepayInstallmentResponse>>(
      `/installments/${id}/prepay`,
      data,
    );
  },

  cancel: (id: string): Promise<ApiResponse<{ success: boolean }>> => {
    return api.post<ApiResponse<{ success: boolean }>>(
      `/installments/${id}/cancel`,
      {},
    );
  },
};

