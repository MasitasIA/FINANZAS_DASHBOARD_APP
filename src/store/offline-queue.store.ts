import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Transaction } from "@/types";

export interface QueuedTransactionPayload {
  queueId: string;
  idempotencyKey: string;
  createdAt: string;
  payload: Omit<Transaction, "id" | "createdAt" | "updatedAt">;
  lastError?: string;
}

interface OfflineQueueState {
  pendingTransactions: QueuedTransactionPayload[];
  isSyncing: boolean;
  enqueueTransaction: (
    payload: Omit<Transaction, "id" | "createdAt" | "updatedAt">,
  ) => QueuedTransactionPayload;
  removeQueuedTransaction: (queueId: string) => void;
  markQueueItemError: (queueId: string, errorMsg: string) => void;
  setSyncing: (syncing: boolean) => void;
  clearQueue: () => void;
}

export const useOfflineQueueStore = create<OfflineQueueState>()(
  persist(
    (set) => ({
      pendingTransactions: [],
      isSyncing: false,

      enqueueTransaction: (payload) => {
        const idempotencyKey =
          payload.idempotencyKey ||
          `off-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const item: QueuedTransactionPayload = {
          queueId: idempotencyKey,
          idempotencyKey,
          createdAt: new Date().toISOString(),
          payload: {
            ...payload,
            idempotencyKey,
          },
        };
        set((state) => ({
          pendingTransactions: [...state.pendingTransactions, item],
        }));
        return item;
      },

      removeQueuedTransaction: (queueId) =>
        set((state) => ({
          pendingTransactions: state.pendingTransactions.filter(
            (i) => i.queueId !== queueId,
          ),
        })),

      markQueueItemError: (queueId, errorMsg) =>
        set((state) => ({
          pendingTransactions: state.pendingTransactions.map((i) =>
            i.queueId === queueId ? { ...i, lastError: errorMsg } : i,
          ),
        })),

      setSyncing: (isSyncing) => set({ isSyncing }),

      clearQueue: () => set({ pendingTransactions: [] }),
    }),
    {
      name: "unpo-offline-mutation-queue-v1",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        pendingTransactions: state.pendingTransactions,
      }),
    },
  ),
);
