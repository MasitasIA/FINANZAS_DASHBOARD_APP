import { colorScheme, cssInterop, vars } from "nativewind";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getThemeVars } from "./palettes";
import {
  useUpdateUserSettings,
  useUserSettings,
} from "@/hooks/useRecurringExpenses";
import { useSimulatorStore } from "@/store/simulator.store";
import { useThemeStore } from "@/store/theme.store";

// Registrar SafeAreaView en NativeWind v4 para que className funcione sin anular los bordes seguros nativos
cssInterop(SafeAreaView, { className: "style" });

/**
 * Estilos globales de tema. Envuelve toda la app y:
 *  1. Inyecta las variables CSS `--color-*` del tema y color de acento activos (`vars()`), de las que dependen
 *     todas las clases de color (`bg-surface-900`, `text-text-primary`, `bg-primary-600`…).
 *  2. Sincroniza NativeWind (`dark:` variants) y el esquema nativo (Alert, teclado) con el tema.
 *  3. En web copia las variables a <html> para que también apliquen a los Modal (portal).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const mode = useThemeStore((s) => s.mode);
  const accent = useThemeStore((s) => s.accent);
  const activeVars = useMemo(() => getThemeVars(mode, accent), [mode, accent]);
  const themeStyle = useMemo(() => vars(activeVars), [activeVars]);

  useEffect(() => {
    colorScheme.set(mode);

    if (Platform.OS === "web" && typeof document !== "undefined") {
      const root = document.documentElement;
      for (const [name, value] of Object.entries(activeVars)) {
        root.style.setProperty(name, value);
      }
      root.style.colorScheme = mode;
    }
  }, [mode, activeVars]);

  return (
    <View style={[{ flex: 1 }, themeStyle]} className="flex-1 bg-surface-900">
      {children}
    </View>
  );
}

/**
 * Aplica al tema local y al Simulador de Presupuesto los valores guardados en `user_settings` (D1)
 * del usuario autenticado, y sincroniza hacia la nube cualquier cambio del simulador para compartirlo entre dispositivos.
 * Debe montarse dentro de <QueryClientProvider>.
 */
export function ThemeSync({ enabled }: { enabled: boolean }) {
  const { data } = useUserSettings(enabled);
  const { mutate: updateSettings } = useUpdateUserSettings();
  const setMode = useThemeStore((s) => s.setMode);
  const setAccent = useThemeStore((s) => s.setAccent);
  const remoteTheme = data?.theme;
  const remoteAccent = data?.accentTheme;
  const remoteSimulator = data?.simulatorData;
  const remoteUserId = data?.userId;

  const simHydrated = useSimulatorStore((s) => s.hydrated);
  const localRevision = useSimulatorStore((s) => s.localRevision);
  const hydrateFromCloud = useSimulatorStore((s) => s.hydrateFromCloud);
  const setCloudSyncStatus = useSimulatorStore((s) => s.setCloudSyncStatus);

  const lastAppliedCloudJsonRef = useRef<string | null>(null);
  const initialCloudCheckedUserRef = useRef<string | null>(null);

  useEffect(() => {
    if (remoteTheme) setMode(remoteTheme);
  }, [remoteTheme, setMode]);

  useEffect(() => {
    if (remoteAccent) setAccent(remoteAccent);
  }, [remoteAccent, setAccent]);

  // 1. Al cargar settings desde la nube (D1), hidratar el simulador local o subir el local si la nube aún está vacía
  useEffect(() => {
    if (!enabled || !simHydrated || !remoteUserId) return;

    if (remoteSimulator) {
      const incomingJson = JSON.stringify({
        currency: remoteSimulator.currency,
        dollarType: remoteSimulator.dollarType,
        customUsdRate: remoteSimulator.customUsdRate,
        customEurRate: remoteSimulator.customEurRate,
        incomes: remoteSimulator.incomes,
        expenses: remoteSimulator.expenses,
      });

      if (lastAppliedCloudJsonRef.current !== incomingJson) {
        lastAppliedCloudJsonRef.current = incomingJson;
        hydrateFromCloud(remoteSimulator);
      }
      initialCloudCheckedUserRef.current = remoteUserId;
    } else if (initialCloudCheckedUserRef.current !== remoteUserId) {
      // El usuario aún no tenía presupuesto simulado en la nube -> subir el estado local inicial
      initialCloudCheckedUserRef.current = remoteUserId;
      const st = useSimulatorStore.getState();
      const payload = {
        currency: st.currency,
        dollarType: st.dollarType,
        customUsdRate: st.customUsdRate,
        customEurRate: st.customEurRate,
        incomes: st.incomes.map((i) => ({
          ...i,
          currency: i.currency ?? st.currency,
        })),
        expenses: st.expenses.map((e) => ({
          ...e,
          currency: e.currency ?? st.currency,
        })),
      };
      lastAppliedCloudJsonRef.current = JSON.stringify(payload);
      setCloudSyncStatus("syncing");
      updateSettings(
        { simulatorData: payload },
        {
          onSuccess: () => setCloudSyncStatus("synced"),
          onError: () => setCloudSyncStatus("error"),
        },
      );
    }
  }, [
    enabled,
    simHydrated,
    remoteUserId,
    remoteSimulator,
    hydrateFromCloud,
    setCloudSyncStatus,
    updateSettings,
  ]);

  // 2. Cada vez que el usuario modifica su presupuesto simulado localmente, guardarlo en la nube (con debounce de 700ms)
  useEffect(() => {
    if (!enabled || !simHydrated || localRevision === 0) return;

    setCloudSyncStatus("syncing");
    const timer = setTimeout(() => {
      const st = useSimulatorStore.getState();
      const payload = {
        currency: st.currency,
        dollarType: st.dollarType,
        customUsdRate: st.customUsdRate,
        customEurRate: st.customEurRate,
        incomes: st.incomes.map((i) => ({
          ...i,
          currency: i.currency ?? st.currency,
        })),
        expenses: st.expenses.map((e) => ({
          ...e,
          currency: e.currency ?? st.currency,
        })),
      };
      const nextJson = JSON.stringify(payload);
      if (lastAppliedCloudJsonRef.current === nextJson) {
        setCloudSyncStatus("synced");
        return;
      }
      lastAppliedCloudJsonRef.current = nextJson;
      updateSettings(
        { simulatorData: payload },
        {
          onSuccess: () => setCloudSyncStatus("synced"),
          onError: () => setCloudSyncStatus("error"),
        },
      );
    }, 700);

    return () => clearTimeout(timer);
  }, [enabled, simHydrated, localRevision, setCloudSyncStatus, updateSettings]);

  return null;
}
