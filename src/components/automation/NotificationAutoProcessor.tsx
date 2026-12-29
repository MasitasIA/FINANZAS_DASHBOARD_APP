import { useCallback, useEffect, useRef } from "react";
import { AppState, type AppStateStatus, Platform } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import {
  UnpoNotificationListener,
  type NativeFinancialNotificationEvent,
} from "../../../modules/unpo-notification-listener";
import { auth } from "@/lib/firebase";
import { useAccounts } from "@/hooks/useAccounts";
import { useCategories } from "@/hooks/useCategories";
import { useTransactions } from "@/hooks/useTransactions";
import { useAutomationStore } from "@/store/automation.store";
import { showToast } from "@/store/toast.store";
import { processRawNotification } from "@/automation/processor";
import { formatCurrency } from "@/utils/formatters";

/**
 * Procesador en primer y segundo plano de notificaciones financieras Android.
 * - Hidrata configuración aislada por usuario autenticado.
 * - Sincroniza la lista blanca de paquetes autorizados hacia EncryptedNotificationStore (Kotlin).
 * - Drena eventos pendientes guardados mientras UNPO estuvo cerrada y escucha eventos en vivo.
 * - Reutiliza transactionsService.create (offline queue + Cloudflare D1) y actualiza cachés.
 */
export function NotificationAutoProcessor({ enabled }: { enabled: boolean }) {
  const queryClient = useQueryClient();
  const userId = auth.currentUser?.uid ?? (enabled ? "local-user" : null);

  const hydrateForUser = useAutomationStore((s) => s.hydrateForUser);
  const resetForLogout = useAutomationStore((s) => s.resetForLogout);
  const automationEnabled = useAutomationStore((s) => s.enabled);
  const appConfigs = useAutomationStore((s) => s.appConfigs);
  const customApps = useAutomationStore((s) => s.customApps);
  const hydrated = useAutomationStore((s) => s.hydrated);

  const { data: accountsData } = useAccounts();
  const { data: categoriesData } = useCategories();
  const { data: transactionsData } = useTransactions({ pageSize: 100 });

  const accountsRef = useRef(accountsData?.data ?? []);
  const categoriesRef = useRef(categoriesData?.data ?? []);
  const transactionsRef = useRef(transactionsData?.data ?? []);
  const processingRef = useRef(false);

  useEffect(() => {
    accountsRef.current = accountsData?.data ?? [];
    categoriesRef.current = categoriesData?.data ?? [];
    transactionsRef.current = transactionsData?.data ?? [];
  }, [accountsData?.data, categoriesData?.data, transactionsData?.data]);

  // 1. Aislamiento estricto por usuario
  useEffect(() => {
    if (!enabled || !userId) {
      resetForLogout();
      if (Platform.OS === "android") {
        UnpoNotificationListener.setAllowedPackages([]);
      }
      return;
    }
    void hydrateForUser(userId);
  }, [enabled, userId, hydrateForUser, resetForLogout]);

  // 2. Sincronizar lista blanca nativa (privacidad: el servicio Kotlin solo lee apps autorizadas)
  useEffect(() => {
    if (Platform.OS !== "android" || !hydrated) return;
    if (!enabled || !userId || !automationEnabled) {
      UnpoNotificationListener.setAllowedPackages([]);
      return;
    }
    const allowed = useAutomationStore.getState().getAuthorizedPackages();
    UnpoNotificationListener.setAllowedPackages(allowed);
  }, [enabled, userId, hydrated, automationEnabled, appConfigs, customApps]);

  const handleEventsBatch = useCallback(
    async (events: NativeFinancialNotificationEvent[]) => {
      if (!userId || events.length === 0) return;
      const store = useAutomationStore.getState();
      if (!store.enabled) return;

      const processedIds: string[] = [];
      let createdAny = false;
      let pendingCount = 0;

      for (const evt of events) {
        const currentStore = useAutomationStore.getState();
        const outcome = await processRawNotification(evt, {
          userId,
          appConfigs: currentStore.appConfigs,
          customApps: currentStore.customApps,
          merchantRules: currentStore.merchantRules,
          existingRecords: currentStore.records,
          existingTransactions: transactionsRef.current,
          accounts: accountsRef.current,
          categories: categoriesRef.current,
        });

        if (outcome.record) {
          currentStore.addRecord(outcome.record);
          if (outcome.didCreateTransaction) {
            createdAny = true;
            showToast({
              type: "success",
              title: `Movimiento registrado (${outcome.record.appName})`,
              message: `${outcome.record.merchant} · ${formatCurrency(outcome.record.amount, outcome.record.currency)}`,
            });
          } else if (outcome.record.status === "pending_confirmation") {
            pendingCount += 1;
          }
        }
        processedIds.push(evt.id);
      }

      if (processedIds.length > 0) {
        await UnpoNotificationListener.acknowledgeNotifications(processedIds);
      }

      if (createdAny) {
        await queryClient.invalidateQueries();
      } else if (pendingCount > 0) {
        showToast({
          type: "info",
          title:
            pendingCount === 1
              ? "1 movimiento detectado para confirmar"
              : `${pendingCount} movimientos detectados para confirmar`,
          message: "Revisalos en Automatización de movimientos.",
        });
      }
    },
    [userId, queryClient],
  );

  const drainPending = useCallback(async () => {
    if (
      Platform.OS !== "android" ||
      !UnpoNotificationListener.isNativeAvailable() ||
      !enabled ||
      !userId ||
      !hydrated ||
      processingRef.current
    ) {
      return;
    }

    if (!UnpoNotificationListener.isPermissionGranted()) return;

    processingRef.current = true;
    try {
      const pending = await UnpoNotificationListener.getPendingNotifications();
      if (pending.length > 0) {
        await handleEventsBatch(pending);
      }
    } finally {
      processingRef.current = false;
    }
  }, [enabled, userId, hydrated, handleEventsBatch]);

  // 3. Drenar cola al abrir / volver a primer plano + suscripción en tiempo real
  useEffect(() => {
    if (
      Platform.OS !== "android" ||
      !UnpoNotificationListener.isNativeAvailable() ||
      !enabled ||
      !userId ||
      !hydrated
    ) {
      return;
    }

    void drainPending();

    const sub = UnpoNotificationListener.addNotificationListener((evt) => {
      void handleEventsBatch([evt]);
    });

    const appSub = AppState.addEventListener("change", (state: AppStateStatus) => {
      if (state === "active") {
        void drainPending();
      }
    });

    return () => {
      sub.remove();
      appSub.remove();
    };
  }, [enabled, userId, hydrated, drainPending, handleEventsBatch]);

  return null;
}
