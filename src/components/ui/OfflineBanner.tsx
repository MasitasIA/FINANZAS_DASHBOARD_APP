import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Network from "expo-network";
import { useQueryClient } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "@/theme/useAppTheme";
import { useOfflineQueueStore } from "@/store/offline-queue.store";
import { transactionsService } from "@/services/transactions.service";
import { Typography } from "./Typography";

export function OfflineBanner() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const pendingTransactions = useOfflineQueueStore(
    (s) => s.pendingTransactions,
  );
  const isSyncing = useOfflineQueueStore((s) => s.isSyncing);

  const [isOffline, setIsOffline] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastCheckedText, setLastCheckedText] = useState<string | null>(null);

  const syncPendingQueue = useCallback(async () => {
    if (useOfflineQueueStore.getState().pendingTransactions.length === 0) {
      return;
    }
    const { syncedCount } = await transactionsService.flushOfflineQueue();
    if (syncedCount > 0) {
      void queryClient.invalidateQueries();
    }
  }, [queryClient]);

  const checkState = useCallback(
    async (manual = false) => {
      if (manual) setChecking(true);
      try {
        const state = await Network.getNetworkStateAsync();
        const offline =
          state.isConnected === false || state.isInternetReachable === false;

        setIsOffline((prevOffline) => {
          if (!prevOffline && offline) {
            setPanelOpen(true);
          }
          if (prevOffline && !offline) {
            setPanelOpen(false);
            void syncPendingQueue();
            void queryClient.invalidateQueries();
          }
          return offline;
        });

        if (!offline) {
          void syncPendingQueue();
        }

        if (manual) {
          const nowStr = new Date().toLocaleTimeString("es-AR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          });
          setLastCheckedText(
            offline
              ? `Sigue sin señal (verificado a las ${nowStr})`
              : "¡Conexión restablecida!",
          );
        }
      } catch {
        if (Platform.OS === "web" && typeof navigator !== "undefined") {
          const offline = !navigator.onLine;
          setIsOffline(offline);
          if (offline) setPanelOpen(true);
        }
      } finally {
        if (manual) setChecking(false);
      }
    },
    [queryClient, syncPendingQueue],
  );

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void checkState(false);
    }, 50);

    if (Platform.OS === "web" && typeof window !== "undefined") {
      const handleOnline = () => {
        setIsOffline(false);
        setPanelOpen(false);
        void syncPendingQueue();
        void queryClient.invalidateQueries();
      };
      const handleOffline = () => {
        setIsOffline(true);
        setPanelOpen(true);
      };
      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
      return () => {
        clearTimeout(initialTimer);
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
      };
    }

    const interval = setInterval(() => {
      void checkState(false);
    }, 12000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [checkState, queryClient, syncPendingQueue]);

  if (!isOffline && pendingTransactions.length === 0) return null;

  return (
    <>
      {/* Barra superior dentro del Safe Area que abre el Panel de Sin Conexión / Sincronización */}
      <Pressable
        onPress={() => setPanelOpen(true)}
        style={{ paddingTop: Math.max(insets.top, 8) + 4, paddingBottom: 8 }}
        className="bg-warning-500 px-4 flex-row items-center justify-between z-50 active:opacity-90"
      >
        <View className="flex-row items-center gap-2 flex-1 mr-2">
          <MaterialCommunityIcons
            name={isOffline ? "cloud-off-outline" : "cloud-sync-outline"}
            size={17}
            color="#ffffff"
          />
          <Typography
            numberOfLines={1}
            className="text-white text-xs font-bold flex-1"
          >
            {isOffline
              ? `Sin conexión${pendingTransactions.length > 0 ? ` • ${pendingTransactions.length} en cola para sincronizar` : " • Cola offline activa"}`
              : isSyncing
                ? `Sincronizando ${pendingTransactions.length} movimiento(s)...`
                : `${pendingTransactions.length} movimiento(s) pendientes de sincronizar`}
          </Typography>
        </View>
        <View className="px-2.5 py-0.5 rounded-full bg-black/20">
          <Typography className="text-white text-[10px] font-bold">
            Ver panel
          </Typography>
        </View>
      </Pressable>

      {/* Panel Modal de Sin Conexión */}
      <Modal
        visible={panelOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPanelOpen(false)}
      >
        <View
          style={{
            flex: 1,
            paddingTop: Math.max(insets.top, 20),
            paddingBottom: Math.max(insets.bottom, 20),
          }}
          className="flex-1 bg-black/65 items-center justify-center px-4"
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPanelOpen(false)}
            accessibilityLabel="Minimizar panel sin conexión"
          />

          <View className="w-full max-w-sm bg-surface-800 rounded-3xl p-5 border border-surface-600/80 shadow-2xl gap-4">
            {/* Cabecera del Panel */}
            <View className="items-center gap-2 pt-1">
              <View className="w-16 h-16 rounded-3xl bg-warning-500/15 border border-warning-500/30 items-center justify-center">
                <MaterialCommunityIcons
                  name="wifi-off"
                  size={34}
                  color={colors.warning[500]}
                />
              </View>
              <Typography variant="h2" className="text-center">
                Sin conexión a Internet
              </Typography>
              <Typography
                variant="caption"
                muted
                className="text-center text-xs px-2"
              >
                No pudimos conectar con los servidores de UNPO: Finanzas. Tus
                datos recientes siguen protegidos en tu dispositivo.
              </Typography>
            </View>

            {/* Estado de funciones en Modo Sin Conexión */}
            <View className="bg-surface-900 p-3.5 rounded-2xl border border-surface-600/60 gap-2.5">
              <Typography
                variant="caption"
                className="font-bold uppercase tracking-wider text-text-secondary text-[10px]"
              >
                ¿Qué puedes hacer sin conexión?
              </Typography>

              <View className="flex-row items-center gap-2.5">
                <MaterialCommunityIcons
                  name="check-circle-outline"
                  size={17}
                  color={colors.success[500]}
                />
                <Typography className="text-xs text-text-primary flex-1">
                  Consultar saldos, cuentas, metas y calendario en caché
                </Typography>
              </View>

              <View className="flex-row items-center gap-2.5">
                <MaterialCommunityIcons
                  name="check-circle-outline"
                  size={17}
                  color={colors.success[500]}
                />
                <Typography className="text-xs text-text-primary flex-1">
                  Usar el Simulador de Presupuestos y cambiar preferencias
                </Typography>
              </View>

              <View className="flex-row items-center gap-2.5">
                <MaterialCommunityIcons
                  name="cloud-upload-outline"
                  size={17}
                  color={colors.primary[500]}
                />
                <Typography className="text-xs text-text-primary flex-1">
                  Los movimientos nuevos se guardan en la cola local y se
                  sincronizan automáticamente al volver la señal (
                  {pendingTransactions.length} en cola)
                </Typography>
              </View>
            </View>

            {lastCheckedText && (
              <Typography
                variant="caption"
                muted
                className="text-center text-[11px]"
              >
                {lastCheckedText}
              </Typography>
            )}

            {/* Botones de acción */}
            <View className="gap-2 pt-1">
              <Pressable
                onPress={() => void checkState(true)}
                disabled={checking}
                className="bg-primary-600 py-3 rounded-2xl flex-row items-center justify-center gap-2 active:opacity-85"
              >
                {checking ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <MaterialCommunityIcons
                    name="refresh"
                    size={18}
                    color={colors.white}
                  />
                )}
                <Typography className="text-white font-bold text-sm">
                  {checking ? "Verificando red..." : "Reintentar conexión"}
                </Typography>
              </Pressable>

              <Pressable
                onPress={() => setPanelOpen(false)}
                className="bg-surface-700 py-2.5 rounded-2xl items-center justify-center active:opacity-80"
              >
                <Typography className="text-text-primary font-semibold text-xs">
                  Continuar en modo lectura (Minimizar)
                </Typography>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
