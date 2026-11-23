import { colorScheme, cssInterop, vars } from "nativewind";
import { useEffect, useMemo, type ReactNode } from "react";
import { Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getThemeVars } from "./palettes";
import { useUserSettings } from "@/hooks/useRecurringExpenses";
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
 * Aplica al tema local los valores guardados en `user_settings.theme` y `user_settings.accent_theme` (D1) del usuario autenticado.
 * Debe montarse dentro de <QueryClientProvider>.
 */
export function ThemeSync({ enabled }: { enabled: boolean }) {
  const { data } = useUserSettings(enabled);
  const setMode = useThemeStore((s) => s.setMode);
  const setAccent = useThemeStore((s) => s.setAccent);
  const remoteTheme = data?.theme;
  const remoteAccent = data?.accentTheme;

  useEffect(() => {
    if (remoteTheme) setMode(remoteTheme);
  }, [remoteTheme, setMode]);

  useEffect(() => {
    if (remoteAccent) setAccent(remoteAccent);
  }, [remoteAccent, setAccent]);

  return null;
}
