import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import {
  errorLogsService,
  type ErrorLogsFilterParams,
} from "@/services/error-logs.service";

export const errorLogsKeys = {
  all: ["error-logs"] as const,
  access: (uid?: string | null) => ["error-logs", "access", uid ?? "anon"] as const,
  list: (filters: ErrorLogsFilterParams) => ["error-logs", "list", filters] as const,
};

/** Consulta segura al Worker para saber si el usuario actual tiene rol de administrador. */
export function useErrorAdminAccess() {
  const uid = auth.currentUser?.uid ?? null;
  const enabled = !isFirebaseConfigured || Boolean(uid);

  const query = useQuery({
    queryKey: errorLogsKeys.access(uid),
    queryFn: () => errorLogsService.checkAccess(),
    enabled,
    staleTime: 1000 * 60 * 10,
    retry: false,
  });

  return {
    isAdmin: Boolean(query.data?.data?.isAdmin),
    isLoading: query.isLoading,
  };
}

export function useAdminErrorLogs(
  filters: ErrorLogsFilterParams,
  enabled = true,
) {
  return useQuery({
    queryKey: errorLogsKeys.list(filters),
    queryFn: () => errorLogsService.listAdmin(filters),
    enabled,
    staleTime: 1000 * 30,
  });
}

export function useResolveErrorLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) =>
      errorLogsService.setResolved(id, resolved),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: errorLogsKeys.all });
    },
  });
}

export function useDeleteErrorLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => errorLogsService.remove(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: errorLogsKeys.all });
    },
  });
}

export function useClearErrorLogs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scope: "resolved" | "all") => errorLogsService.bulkClear(scope),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: errorLogsKeys.all });
    },
  });
}
