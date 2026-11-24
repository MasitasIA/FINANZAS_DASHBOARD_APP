import * as Network from "expo-network";
import { Platform } from "react-native";
import { api } from "@/lib/api";
import { useOfflineQueueStore } from "@/store/offline-queue.store";
import type { ApiResponse, PaginatedResponse, Transaction } from "@/types";

const USE_MOCK = process.env.EXPO_PUBLIC_USE_MOCK === "true";
const getMock = () => import("@/lib/mock/handlers");

export interface TransactionFilters {
  accountId?:  string;
  categoryId?: string;
  goalId?:     string;
  type?:       "income" | "expense" | "transfer";
  startDate?:  string;
  endDate?:    string;
  page?:       number;
  pageSize?:   number;
}

export const transactionsService = {
  list: async (
    filters: TransactionFilters = {}
  ): Promise<PaginatedResponse<Transaction>> => {
    if (USE_MOCK) return (await getMock()).mockTransactionHandlers.list(filters);

    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined) params.set(k, String(v));
    });
    const qs = params.toString();
    return api.get<PaginatedResponse<Transaction>>(
      `/transactions${qs ? `?${qs}` : ""}`
    );
  },

  get: async (id: string): Promise<ApiResponse<Transaction>> => {
    if (USE_MOCK) return (await getMock()).mockTransactionHandlers.get(id);
    return api.get<ApiResponse<Transaction>>(`/transactions/${id}`);
  },

  create: async (
    data: Omit<Transaction, "id" | "createdAt" | "updatedAt">,
  ): Promise<ApiResponse<Transaction>> => {
    if (USE_MOCK)
      return (await getMock()).mockTransactionHandlers.create(data);

    const idempotencyKey =
      data.idempotencyKey ||
      `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const payloadWithKey = { ...data, idempotencyKey };

    let isOffline = false;
    try {
      const state = await Network.getNetworkStateAsync();
      isOffline =
        state.isConnected === false || state.isInternetReachable === false;
    } catch {
      if (Platform.OS === "web" && typeof navigator !== "undefined") {
        isOffline = !navigator.onLine;
      }
    }

    if (isOffline) {
      const queued =
        useOfflineQueueStore.getState().enqueueTransaction(payloadWithKey);
      const now = new Date().toISOString();
      return {
        success: true,
        data: {
          ...payloadWithKey,
          id: queued.queueId,
          createdAt: now,
          updatedAt: now,
        },
      };
    }

    try {
      return await api.post<ApiResponse<Transaction>>(
        "/transactions",
        payloadWithKey,
      );
    } catch (err: any) {
      // Si falló por error de red (TypeError / Network request failed), encolar offline
      const msg = String(err?.message || "");
      const isNetworkFailure =
        err instanceof TypeError ||
        msg.toLowerCase().includes("network") ||
        msg.toLowerCase().includes("failed to fetch");
      if (isNetworkFailure) {
        const queued =
          useOfflineQueueStore.getState().enqueueTransaction(payloadWithKey);
        const now = new Date().toISOString();
        return {
          success: true,
          data: {
            ...payloadWithKey,
            id: queued.queueId,
            createdAt: now,
            updatedAt: now,
          },
        };
      }
      throw err;
    }
  },

  flushOfflineQueue: async (): Promise<{
    syncedCount: number;
    remainingCount: number;
  }> => {
    const store = useOfflineQueueStore.getState();
    if (store.isSyncing || store.pendingTransactions.length === 0) {
      return {
        syncedCount: 0,
        remainingCount: store.pendingTransactions.length,
      };
    }

    store.setSyncing(true);
    let syncedCount = 0;

    try {
      for (const item of [...store.pendingTransactions]) {
        try {
          await api.post<ApiResponse<Transaction>>(
            "/transactions",
            item.payload,
          );
          store.removeQueuedTransaction(item.queueId);
          syncedCount++;
        } catch (err: any) {
          const msg = String(err?.message || "Error al sincronizar");
          store.markQueueItemError(item.queueId, msg);
          // Si sigue sin red, detener el ciclo
          if (
            err instanceof TypeError ||
            msg.toLowerCase().includes("network") ||
            msg.toLowerCase().includes("failed to fetch")
          ) {
            break;
          }
        }
      }
    } finally {
      store.setSyncing(false);
    }

    return {
      syncedCount,
      remainingCount: useOfflineQueueStore.getState().pendingTransactions.length,
    };
  },

  update: async (
    id: string,
    data: Partial<Omit<Transaction, "id" | "createdAt" | "updatedAt">>
  ): Promise<ApiResponse<Transaction>> => {
    if (USE_MOCK) return (await getMock()).mockTransactionHandlers.update(id, data);
    return api.patch<ApiResponse<Transaction>>(`/transactions/${id}`, data);
  },

  delete: async (id: string): Promise<ApiResponse<null>> => {
    if (USE_MOCK) return (await getMock()).mockTransactionHandlers.delete(id);
    return api.delete<ApiResponse<null>>(`/transactions/${id}`);
  },
};
