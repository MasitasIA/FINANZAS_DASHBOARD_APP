import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { transactionsService, type TransactionFilters } from "@/services/transactions.service";
import { notifyBudgetAlert } from "@/lib/notifications";
import type { ApiResponse, Budget, Transaction } from "@/types";

// ─── Query Keys ──────────────────────────────────────────────────────────────

export const transactionKeys = {
  all:    () => ["transactions"] as const,
  lists:  (filters?: TransactionFilters) =>
            [...transactionKeys.all(), "list", filters] as const,
  detail: (id: string) => [...transactionKeys.all(), id] as const,
};

// ─── Queries ─────────────────────────────────────────────────────────────────

export function useTransactions(filters: TransactionFilters = {}) {
  return useQuery({
    queryKey: transactionKeys.lists(filters),
    queryFn:  () => transactionsService.list(filters),
    staleTime: 1000 * 60, // 1 minuto
  });
}

export function useTransaction(id: string) {
  return useQuery({
    queryKey: transactionKeys.detail(id),
    queryFn:  () => transactionsService.get(id),
    enabled:  Boolean(id),
  });
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export function useCreateTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<Transaction, "id" | "createdAt" | "updatedAt">) =>
      transactionsService.create(data),
    onSuccess: (_res, variables) => {
      // Verificar umbrales de presupuesto (80% y 100%) al registrar un gasto
      // Busca en todas las entradas cacheadas bajo ["budgets", currency, month, year]
      if (variables.type === "expense" && variables.categoryId) {
        try {
          const allBudgetQueries = qc.getQueriesData<ApiResponse<Budget[]>>({
            queryKey: ["budgets"],
          });
          const txCurr = variables.currency || "ARS";
          let matchedBudget: Budget | undefined;
          for (const [, cached] of allBudgetQueries) {
            const found = cached?.data?.find(
              (b) =>
                b.categoryId === variables.categoryId &&
                (b.currency || "ARS") === txCurr,
            );
            if (found) {
              matchedBudget = found;
              break;
            }
          }
          if (matchedBudget && matchedBudget.amount > 0) {
            const prevSpent = matchedBudget.spentAmount ?? 0;
            const prevPct = (prevSpent / matchedBudget.amount) * 100;
            const nextSpent = prevSpent + variables.amount;
            const nextPct = Math.round(
              (nextSpent / matchedBudget.amount) * 100,
            );

            if (
              (prevPct < 80 && nextPct >= 80) ||
              (prevPct < 100 && nextPct >= 100)
            ) {
              void notifyBudgetAlert(
                matchedBudget.categoryName || "Presupuesto",
                nextPct,
                nextSpent,
                matchedBudget.amount,
                matchedBudget.currency,
              );
            }
          }
        } catch {
          // No interrumpir flujo si falla la notificación local
        }
      }

      qc.invalidateQueries({ queryKey: transactionKeys.all() });
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["reports"] });
      qc.invalidateQueries({ queryKey: ["budgets"] });
      qc.invalidateQueries({ queryKey: ["installments"] });
      qc.invalidateQueries({ queryKey: ["statements"] });
    },
  });
}

export function useUpdateTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Partial<Omit<Transaction, "id" | "createdAt" | "updatedAt">>;
    }) => transactionsService.update(id, data),
    onSuccess: (_res, { id }) => {
      qc.invalidateQueries({ queryKey: transactionKeys.all() });
      qc.invalidateQueries({ queryKey: transactionKeys.detail(id) });
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["reports"] });
      qc.invalidateQueries({ queryKey: ["budgets"] });
      qc.invalidateQueries({ queryKey: ["installments"] });
      qc.invalidateQueries({ queryKey: ["statements"] });
    },
  });
}

export function useDeleteTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => transactionsService.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: transactionKeys.all() });
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["goals"] });
      qc.invalidateQueries({ queryKey: ["reports"] });
      qc.invalidateQueries({ queryKey: ["budgets"] });
      qc.invalidateQueries({ queryKey: ["installments"] });
      qc.invalidateQueries({ queryKey: ["statements"] });
    },
  });
}

