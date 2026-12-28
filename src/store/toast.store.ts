import { create } from "zustand";
import { hapticError, hapticSuccess, hapticWarning } from "@/lib/haptics";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration?: number;
}

interface ToastState {
  toast: ToastItem | null;
  show: (params: Omit<ToastItem, "id">) => void;
  dismiss: () => void;
}

let dismissTimer: ReturnType<typeof setTimeout> | null = null;

export const useToastStore = create<ToastState>((set) => ({
  toast: null,
  show: (params) => {
    if (dismissTimer) {
      clearTimeout(dismissTimer);
      dismissTimer = null;
    }

    if (params.type === "success") hapticSuccess();
    else if (params.type === "error") hapticError();
    else if (params.type === "warning") hapticWarning();

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const duration = params.duration ?? 2800;

    set({
      toast: {
        id,
        ...params,
        duration,
      },
    });

    dismissTimer = setTimeout(() => {
      set((state) => (state.toast?.id === id ? { toast: null } : state));
      dismissTimer = null;
    }, duration);
  },
  dismiss: () => {
    if (dismissTimer) {
      clearTimeout(dismissTimer);
      dismissTimer = null;
    }
    set({ toast: null });
  },
}));

/** Helper imperativo para disparar toasts desde cualquier pantalla o mutación. */
export const showToast = (params: Omit<ToastItem, "id">) =>
  useToastStore.getState().show(params);
