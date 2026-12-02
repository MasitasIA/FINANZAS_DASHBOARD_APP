import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { installmentsService } from "@/services/installments.service";
import type {
  CreateInstallmentPayload,
  PrepayInstallmentPayload,
} from "@/types";

export const INSTALLMENTS_KEY = ["installments"];

export function useInstallments(
  accountId?: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: [...INSTALLMENTS_KEY, accountId],
    queryFn: () => installmentsService.list(accountId),
    enabled: options?.enabled ?? true,
  });
}

export function useCreateInstallment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateInstallmentPayload) =>
      installmentsService.create(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: INSTALLMENTS_KEY });
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["account", variables.accountId] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["statements"] });
    },
  });
}

export function usePrepayInstallment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: PrepayInstallmentPayload;
    }) => installmentsService.prepay(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INSTALLMENTS_KEY });
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["account"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["statements"] });
      queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
  });
}

export function useCancelInstallment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => installmentsService.cancel(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INSTALLMENTS_KEY });
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["account"] });
    },
  });
}

