import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  netWorthService,
  type CreateNetWorthItemPayload,
  type UpsertNetWorthSnapshotPayload,
} from "@/services/net-worth.service";
import type { Currency } from "@/types";

export const netWorthKeys = {
  all: () => ["net-worth"] as const,
  items: () => [...netWorthKeys.all(), "items"] as const,
  snapshots: (baseCurrency: Currency) =>
    [...netWorthKeys.all(), "snapshots", baseCurrency] as const,
};

export function useNetWorthItems() {
  return useQuery({
    queryKey: netWorthKeys.items(),
    queryFn: () => netWorthService.listItems(),
    staleTime: 1000 * 60 * 2,
  });
}

export function useNetWorthSnapshots(baseCurrency: Currency = "ARS") {
  return useQuery({
    queryKey: netWorthKeys.snapshots(baseCurrency),
    queryFn: () => netWorthService.listSnapshots(baseCurrency),
    staleTime: 1000 * 60 * 5,
  });
}

export function useCreateNetWorthItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateNetWorthItemPayload) =>
      netWorthService.createItem(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: netWorthKeys.items() });
    },
  });
}

export function useUpdateNetWorthItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Partial<CreateNetWorthItemPayload>;
    }) => netWorthService.updateItem(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: netWorthKeys.items() });
    },
  });
}

export function useDeleteNetWorthItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => netWorthService.deleteItem(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: netWorthKeys.items() });
    },
  });
}

export function useSaveNetWorthSnapshot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpsertNetWorthSnapshotPayload) =>
      netWorthService.saveSnapshot(payload),
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({
        queryKey: netWorthKeys.snapshots(vars.baseCurrency),
      });
    },
  });
}
