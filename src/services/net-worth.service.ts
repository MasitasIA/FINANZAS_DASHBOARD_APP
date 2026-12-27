import { api } from "@/lib/api";
import type {
  ApiResponse,
  Currency,
  NetWorthItem,
  NetWorthItemKind,
  NetWorthSnapshot,
} from "@/types";

export interface CreateNetWorthItemPayload {
  kind: NetWorthItemKind;
  name: string;
  category?: string;
  ticker?: string | null;
  quantity?: number | null;
  avgCost?: number | null;
  currentValue: number;
  currency: Currency;
  notes?: string | null;
}

export interface UpsertNetWorthSnapshotPayload {
  snapshotDate: string;
  baseCurrency: Currency;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  usdRate?: number | null;
  eurRate?: number | null;
}

export const netWorthService = {
  listItems: () => api.get<ApiResponse<NetWorthItem[]>>("/net-worth/items"),

  createItem: (payload: CreateNetWorthItemPayload) =>
    api.post<ApiResponse<NetWorthItem>>("/net-worth/items", payload),

  updateItem: (id: string, payload: Partial<CreateNetWorthItemPayload>) =>
    api.patch<ApiResponse<NetWorthItem>>(`/net-worth/items/${id}`, payload),

  deleteItem: (id: string) =>
    api.delete<ApiResponse<null>>(`/net-worth/items/${id}`),

  listSnapshots: (baseCurrency: Currency = "ARS") =>
    api.get<ApiResponse<NetWorthSnapshot[]>>(
      `/net-worth/snapshots?baseCurrency=${baseCurrency}`,
    ),

  saveSnapshot: (payload: UpsertNetWorthSnapshotPayload) =>
    api.post<ApiResponse<NetWorthSnapshot>>("/net-worth/snapshots", payload),
};
