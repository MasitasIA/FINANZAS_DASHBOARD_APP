import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Currency, ThemeMode } from "@/types";
import type { AccentThemeId } from "@/theme/palettes";

export type CustomizableTabId =
  | "accounts"
  | "calendar"
  | "simulator"
  | "reports"
  | "budgets"
  | "goals";

export interface DashboardSectionsConfig {
  fundsDistribution: boolean;
  budgets: boolean;
  accounts: boolean;
  goals: boolean;
  recurring: boolean;
}

export const DEFAULT_VISIBLE_TABS: Record<CustomizableTabId, boolean> = {
  accounts: true,
  calendar: true,
  simulator: true,
  reports: true,
  budgets: false, // En el Sidebar por defecto
  goals: false, // Movido al Sidebar por defecto
};

export const DEFAULT_DASHBOARD_SECTIONS: DashboardSectionsConfig = {
  fundsDistribution: true,
  budgets: true,
  accounts: true,
  goals: true,
  recurring: true,
};

interface ThemeState {
  /** Tema activo ("light" | "dark"). Se sincroniza con `user_settings.theme` al iniciar sesión. */
  mode: ThemeMode;
  /** Paleta de color de acento ("crimson" | "ocean" | "emerald" | "violet" | "amber" | "rose"). */
  accent: AccentThemeId;
  /** Pestañas visibles en la barra de navegación inferior (Inicio siempre está activo). */
  visibleTabs: Record<CustomizableTabId, boolean>;
  /** Mostrar etiquetas de texto debajo de los iconos de la barra inferior. */
  showTabLabels: boolean;
  /** Modo privacidad: oculta importes sensibles ($ ••••••). */
  privacyMode: boolean;
  /** Moneda preferida por defecto para simulaciones y nuevas operaciones. */
  defaultCurrency: Currency;
  /** Bloques visibles en la pantalla de Inicio (Dashboard). */
  dashboardSections: DashboardSectionsConfig;
  /** Estado efímero del Sidebar deslizable (no se persiste). */
  sidebarOpen: boolean;
  /** Estado efímero del Modal de Personalización (no se persiste). */
  personalizationOpen: boolean;
  /** true cuando se leyó la caché local (evita parpadeo de tema al abrir la app). */
  hydrated: boolean;

  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentThemeId) => void;
  toggleTabVisibility: (tabId: CustomizableTabId) => void;
  setShowTabLabels: (show: boolean) => void;
  setPrivacyMode: (privacy: boolean) => void;
  togglePrivacyMode: () => void;
  setDefaultCurrency: (currency: Currency) => void;
  toggleDashboardSection: (section: keyof DashboardSectionsConfig) => void;
  resetCustomization: () => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setPersonalizationOpen: (open: boolean) => void;
}

/**
 * Estado de UI del tema y personalización de la app.
 * La fuente de verdad de `mode` es la BBDD (`user_settings.theme`);
 * AsyncStorage guarda el tema, acento, pestañas, privacidad y secciones del dashboard.
 */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      mode: "light",
      accent: "crimson",
      visibleTabs: { ...DEFAULT_VISIBLE_TABS },
      showTabLabels: true,
      privacyMode: false,
      defaultCurrency: "ARS",
      dashboardSections: { ...DEFAULT_DASHBOARD_SECTIONS },
      sidebarOpen: false,
      personalizationOpen: false,
      hydrated: false,

      setMode: (mode) => set({ mode }),
      setAccent: (accent) => set({ accent }),
      toggleTabVisibility: (tabId) =>
        set((state) => ({
          visibleTabs: {
            ...state.visibleTabs,
            [tabId]: !state.visibleTabs[tabId],
          },
        })),
      setShowTabLabels: (showTabLabels) => set({ showTabLabels }),
      setPrivacyMode: (privacyMode) => set({ privacyMode }),
      togglePrivacyMode: () =>
        set((state) => ({ privacyMode: !state.privacyMode })),
      setDefaultCurrency: (defaultCurrency) => set({ defaultCurrency }),
      toggleDashboardSection: (section) =>
        set((state) => ({
          dashboardSections: {
            ...state.dashboardSections,
            [section]: !state.dashboardSections[section],
          },
        })),
      resetCustomization: () =>
        set({
          accent: "crimson",
          visibleTabs: { ...DEFAULT_VISIBLE_TABS },
          showTabLabels: true,
          privacyMode: false,
          defaultCurrency: "ARS",
          dashboardSections: { ...DEFAULT_DASHBOARD_SECTIONS },
        }),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      toggleSidebar: () =>
        set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setPersonalizationOpen: (personalizationOpen) =>
        set({ personalizationOpen }),
    }),
    {
      name: "unpo-theme",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        mode: state.mode,
        accent: state.accent,
        visibleTabs: state.visibleTabs,
        showTabLabels: state.showTabLabels,
        privacyMode: state.privacyMode,
        defaultCurrency: state.defaultCurrency,
        dashboardSections: state.dashboardSections,
      }),
      onRehydrateStorage: () => () => {
        useThemeStore.setState({ hydrated: true });
      },
    },
  ),
);
