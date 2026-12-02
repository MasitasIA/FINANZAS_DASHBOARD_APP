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
      if (variables.type === "expense" && variables.categoryId) {
        try {
          const cachedBudgets = qc.getQueryData<ApiResponse<Budget[]>>([
            "budgets",
          ]);
          const budget = cachedBudgets?.data?.find(
            (b) =>
              b.categoryId === variables.categoryId &&
              (b.currency || "ARS") === (variables.currency || "ARS"),
          );
          if (budget && budget.amount > 0) {
            const prevSpent = budget.spentAmount ?? 0;
            const prevPct = (prevSpent / budget.amount) * 100;
            const nextSpent = prevSpent + variables.amount;
            const nextPct = Math.round((nextSpent / budget.amount) * 100);

            if (
              (prevPct < 80 && nextPct >= 80) ||
              (prevPct < 100 && nextPct >= 100)
            ) {
              void notifyBudgetAlert(
                budget.categoryName || "Presupuesto",
                nextPct,
                nextSpent,
                budget.amount,
                budget.currency,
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

