import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import {
  getThemePalette,
  accountColors,
  accentPalettes,
  type AccentThemeId,
  type ThemeColors,
} from "./palettes";
import {
  recurringExpenseKeys,
  useUpdateUserSettings,
} from "@/hooks/useRecurringExpenses";
import { useThemeStore } from "@/store/theme.store";
import type { ThemeMode, UserSettings, UserSettingsPatch } from "@/types";

export { accountColors, accentPalettes };
export type { AccentThemeId };

export interface AppTheme {
  mode: ThemeMode;
  accent: AccentThemeId;
  isDark: boolean;
  /** Paleta (hex) del tema y acento activos, con la misma forma que `colors` de tailwind.config. */
  colors: ThemeColors;
}

/**
 * Tema actual de la app (liviano: sólo lee el store).
 *
 * - Para clases NativeWind usá los tokens normales (`bg-surface-900`, `text-text-primary`, `bg-primary-600`…):
 *   cambian solos con el tema y el color de acento (incluyendo fondos y cards).
 * - Para valores en JS (color de iconos, headers, ActivityIndicator, SVG…) usá `colors`
 *   de este hook en lugar de importar `colors` de tailwind.config.
 */
export function useAppTheme(): AppTheme {
  const mode = useThemeStore((s) => s.mode);
  const accent = useThemeStore((s) => s.accent);
  return useMemo(
    () => ({
      mode,
      accent,
      isDark: mode === "dark",
      colors: getThemePalette(mode, accent),
    }),
    [mode, accent],
  );
}

/**
 * Cambia el tema (light/dark) o la paleta de color (accentTheme) al instante (optimista)
 * y los guarda por usuario en `user_settings` de Cloudflare D1.
 */
export function useSetTheme() {
  const setMode = useThemeStore((s) => s.setMode);
  const setAccent = useThemeStore((s) => s.setAccent);
  const qc = useQueryClient();
  const { mutate, isPending } = useUpdateUserSettings();

  const patchCachedSettings = useCallback(
    (patch: UserSettingsPatch) =>
      qc.setQueryData<UserSettings | undefined>(
        recurringExpenseKeys.settings(),
        (old) => (old ? { ...old, ...patch } : old),
      ),
    [qc],
  );

  const setTheme = useCallback(
    (next: ThemeMode) => {
      const previous = useThemeStore.getState().mode;
      if (next === previous) return;

      setMode(next);
      patchCachedSettings({ theme: next });

      mutate(
        { theme: next },
        {
          onError: () => {
            setMode(previous);
            patchCachedSettings({ theme: previous });
          },
        },
      );
    },
    [mutate, patchCachedSettings, setMode],
  );

  const setAccentTheme = useCallback(
    (next: AccentThemeId) => {
      const previous = useThemeStore.getState().accent;
      if (next === previous) return;

      setAccent(next);
      patchCachedSettings({ accentTheme: next });

      mutate(
        { accentTheme: next },
        {
          onError: () => {
            setAccent(previous);
            patchCachedSettings({ accentTheme: previous });
          },
        },
      );
    },
    [mutate, patchCachedSettings, setAccent],
  );

  return { setTheme, setAccentTheme, isSaving: isPending };
}
