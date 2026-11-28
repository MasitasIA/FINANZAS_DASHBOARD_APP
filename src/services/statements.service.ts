import { api } from "@/lib/api";
import type {
  ApiResponse,
  CreditCardStatement,
  PayStatementPayload,
} from "@/types";

export const statementsService = {
  list: (accountId?: string): Promise<ApiResponse<CreditCardStatement[]>> => {
    const qs = accountId ? `?accountId=${encodeURIComponent(accountId)}` : "";
    return api.get<ApiResponse<CreditCardStatement[]>>(`/statements${qs}`);
  },

  generate: (
    accountId: string,
    closingDate?: string,
    dueDate?: string,
  ): Promise<ApiResponse<CreditCardStatement>> => {
    return api.post<ApiResponse<CreditCardStatement>>("/statements/generate", {
      accountId,
      closingDate,
      dueDate,
    });
  },

  pay: (
    statementId: string,
    data: PayStatementPayload,
  ): Promise<ApiResponse<CreditCardStatement>> => {
    return api.post<ApiResponse<CreditCardStatement>>(
      `/statements/${statementId}/pay`,
      data,
    );
  },
};

