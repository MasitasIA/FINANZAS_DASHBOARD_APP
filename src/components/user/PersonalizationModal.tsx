import React, { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  accentPalettes,
  useAppTheme,
  useSetTheme,
  type AccentThemeId,
} from "@/theme/useAppTheme";
import {
  useThemeStore,
  type CustomizableTabId,
  type DashboardSectionsConfig,
} from "@/store/theme.store";
import { Button, Typography } from "@/components/ui";
import type { Currency } from "@/types";

interface PersonalizationModalProps {
  visible: boolean;
  onClose: () => void;
}

const ACCENT_LIST: {
  id: AccentThemeId;
  label: string;
  preview: string;
  lightSurface: string;
  darkSurface: string;
  desc: string;
}[] = [
  {
    id: "crimson",
    label: "Bermellón UNPO",
    preview: accentPalettes.crimson.preview,
    lightSurface: accentPalettes.crimson.surfaceLight[900],
    darkSurface: accentPalettes.crimson.surfaceDark[800],
    desc: "Rojo Pantone + fondos marfil/obsidiana cálida",
  },
  {
    id: "ocean",
    label: "Océano Azul",
    preview: accentPalettes.ocean.preview,
    lightSurface: accentPalettes.ocean.surfaceLight[900],
    darkSurface: accentPalettes.ocean.surfaceDark[800],
    desc: "Azul financiero + fondos hielo ártico y marino",
  },
  {
    id: "emerald",
    label: "Bosque Esmeralda",
    preview: accentPalettes.emerald.preview,
    lightSurface: accentPalettes.emerald.surfaceLight[900],
    darkSurface: accentPalettes.emerald.surfaceDark[800],
    desc: "Verde ahorro + fondos salvia y pino nocturno",
  },
  {
    id: "violet",
    label: "Violeta Imperial",
    preview: accentPalettes.violet.preview,
    lightSurface: accentPalettes.violet.surfaceLight[900],
    darkSurface: accentPalettes.violet.surfaceDark[800],
    desc: "Amatista + fondos bruma lavanda y cosmos",
  },
  {
    id: "amber",
    label: "Ámbar Dorado",
    preview: accentPalettes.amber.preview,
    lightSurface: accentPalettes.amber.surfaceLight[900],
    darkSurface: accentPalettes.amber.surfaceDark[800],
    desc: "Oro solar + fondos pergamino y espresso",
  },
  {
    id: "rose",
    label: "Rosa Coral",
    preview: accentPalettes.rose.preview,
    lightSurface: accentPalettes.rose.surfaceLight[900],
    darkSurface: accentPalettes.rose.surfaceDark[800],
    desc: "Coral vibrante + fondos cuarzo rosa y ciruela",
  },
];

const TAB_CONFIG_ITEMS: {
  id: CustomizableTabId;
  label: string;
  desc: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  badge?: string;
}[] = [
  {
    id: "accounts",
    label: "Cuentas",
    desc: "Billeteras, bancos y tarjetas",
    icon: "wallet-outline",
  },
  {
    id: "calendar",
    label: "Calendario",
    desc: "Agenda mensual de vencimientos",
    icon: "calendar-month-outline",
  },
  {
    id: "simulator",
    label: "Simulador",
    desc: "Simulador interactivo de presupuestos",
    icon: "calculator-variant-outline",
    badge: "Nuevo",
  },
  {
    id: "reports",
    label: "Reportes",
    desc: "Métricas mensuales, anuales y proyección",
    icon: "chart-pie",
  },
  {
    id: "budgets",
    label: "Presupuestos",
    desc: "En el Sidebar por defecto",
    icon: "chart-arc",
    badge: "Sidebar",
  },
  {
    id: "goals",
    label: "Metas de Ahorro",
    desc: "En el Sidebar por defecto",
    icon: "piggy-bank-outline",
    badge: "Sidebar",
  },
];

const DASHBOARD_SECTION_ITEMS: {
  id: keyof DashboardSectionsConfig;
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}[] = [
  {
    id: "fundsDistribution",
    label: "Distribución de Fondos (3 vías)",
    icon: "chart-timeline-variant",
  },
  {
    id: "budgets",
    label: "Presupuestos del mes",
    icon: "chart-arc",
  },
  {
    id: "accounts",
    label: "Cuentas recientes",
    icon: "wallet-outline",
  },
  {
    id: "goals",
    label: "Metas de ahorro activas",
    icon: "piggy-bank-outline",
  },
  {
    id: "recurring",
    label: "Gastos e ingresos automáticos",
    icon: "calendar-sync-outline",
  },
];

const CURRENCIES: Currency[] = ["ARS", "USD", "EUR"];

export function PersonalizationModal({
  visible,
  onClose,
}: PersonalizationModalProps) {
  const { colors, isDark, accent } = useAppTheme();
  const { setTheme, setAccentTheme } = useSetTheme();
  const insets = useSafeAreaInsets();
  const [activeSection, setActiveSection] = useState<
    "themes" | "tabs" | "extras"
  >("themes");

  const visibleTabs = useThemeStore((s) => s.visibleTabs);
  const toggleTabVisibility = useThemeStore((s) => s.toggleTabVisibility);
  const showTabLabels = useThemeStore((s) => s.showTabLabels);
  const setShowTabLabels = useThemeStore((s) => s.setShowTabLabels);
  const privacyMode = useThemeStore((s) => s.privacyMode);
  const setPrivacyMode = useThemeStore((s) => s.setPrivacyMode);
  const defaultCurrency = useThemeStore((s) => s.defaultCurrency);
  const setDefaultCurrency = useThemeStore((s) => s.setDefaultCurrency);
  const dashboardSections = useThemeStore((s) => s.dashboardSections);
  const toggleDashboardSection = useThemeStore((s) => s.toggleDashboardSection);
  const resetCustomization = useThemeStore((s) => s.resetCustomization);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          paddingTop: Math.max(insets.top, 20),
          paddingBottom: Math.max(insets.bottom, 20),
        }}
        className="flex-1 bg-black/60 items-center justify-center px-4"
      >
        {/* Backdrop hermano (no envuelve al ScrollView para no bloquear el gesto táctil en móvil) */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Cerrar modal"
        />

        <View
          style={{ maxHeight: "90%", flexShrink: 1 }}
          className="w-full max-w-md bg-surface-800 rounded-3xl p-5 border border-surface-600/80 shadow-xl"
        >
          {/* Header */}
          <View className="flex-row items-center justify-between pb-3 border-b border-surface-600/40 shrink-0">
            <View className="flex-row items-center gap-2.5">
              <View className="w-9 h-9 rounded-2xl bg-primary-600/15 items-center justify-center">
                <MaterialCommunityIcons
                  name="palette-swatch-outline"
                  size={20}
                  color={colors.primary[600]}
                />
              </View>
              <View>
                <Typography variant="h3">Personalización</Typography>
                <Typography variant="caption" muted className="text-[11px]">
                  Adapta la app a tu gusto
                </Typography>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              className="w-8 h-8 rounded-full bg-surface-700 items-center justify-center active:opacity-80"
              accessibilityLabel="Cerrar personalización"
            >
              <MaterialCommunityIcons
                name="close"
                size={16}
                color={colors.text.secondary}
              />
            </Pressable>
          </View>

          {/* Selector de pestañas internas */}
          <View className="flex-row bg-surface-900 p-1 rounded-2xl border border-surface-600/60 mt-3 shrink-0">
            {[
              {
                id: "themes" as const,
                label: "Temas",
                icon: "palette-outline",
              },
              {
                id: "tabs" as const,
                label: "Pestañas",
                icon: "dock-bottom",
              },
              {
                id: "extras" as const,
                label: "Inicio y Más",
                icon: "tune-variant",
              },
            ].map((tab) => {
              const active = activeSection === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveSection(tab.id)}
                  className={`flex-1 flex-row items-center justify-center gap-1.5 py-2 rounded-xl ${
                    active ? "bg-primary-600" : ""
                  }`}
                >
                  <MaterialCommunityIcons
                    name={
                      tab.icon as keyof typeof MaterialCommunityIcons.glyphMap
                    }
                    size={15}
                    color={active ? colors.white : colors.text.secondary}
                  />
                  <Typography
                    variant="caption"
                    className={`font-semibold text-xs ${
                      active ? "text-white" : "text-text-secondary"
                    }`}
                  >
                    {tab.label}
                  </Typography>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={true}
            style={{ flexGrow: 0 }}
            contentContainerClassName="pt-4 pb-4 gap-4"
          >
            {activeSection === "themes" && (
              <>
                {/* Modo Claro / Oscuro */}
                <View className="gap-2">
                  <Typography
                    variant="caption"
                    className="font-semibold uppercase tracking-wider text-text-secondary px-1"
                  >
                    Modo de apariencia
                  </Typography>
                  <View className="flex-row gap-2.5">
                    <Pressable
                      onPress={() => setTheme("light")}
                      className={`flex-1 p-3.5 rounded-2xl border items-center gap-1.5 ${
                        !isDark
                          ? "bg-primary-600/15 border-primary-600"
                          : "bg-surface-900 border-surface-600/60"
                      }`}
                    >
                      <MaterialCommunityIcons
                        name="white-balance-sunny"
                        size={22}
                        color={
                          !isDark ? colors.primary[600] : colors.text.secondary
                        }
                      />
                      <Typography
                        className={`text-xs font-bold ${
                          !isDark ? "text-primary-600" : "text-text-primary"
                        }`}
                      >
                        Modo Claro
                      </Typography>
                      <Typography
                        variant="caption"
                        muted
                        className="text-[10px]"
                      >
                        Marfil cálido
                      </Typography>
                    </Pressable>

                    <Pressable
                      onPress={() => setTheme("dark")}
                      className={`flex-1 p-3.5 rounded-2xl border items-center gap-1.5 ${
                        isDark
                          ? "bg-primary-600/15 border-primary-600"
                          : "bg-surface-900 border-surface-600/60"
                      }`}
                    >
                      <MaterialCommunityIcons
                        name="weather-night"
                        size={22}
                        color={
                          isDark ? colors.primary[600] : colors.text.secondary
                        }
                      />
                      <Typography
                        className={`text-xs font-bold ${
                          isDark ? "text-primary-600" : "text-text-primary"
                        }`}
                      >
                        Modo Oscuro
                      </Typography>
                      <Typography
                        variant="caption"
                        muted
                        className="text-[10px]"
                      >
                        Carbón nocturno
                      </Typography>
                    </Pressable>
                  </View>
                </View>

                {/* Color de Acento, Fondos y Cards */}
                <View className="gap-2">
                  <View className="flex-row items-center justify-between px-1">
                    <Typography
                      variant="caption"
                      className="font-semibold uppercase tracking-wider text-text-secondary"
                    >
                      Tema de color (Acento, Fondo y Cards)
                    </Typography>
                    <View className="flex-row items-center gap-1">
                      <MaterialCommunityIcons
                        name="cloud-check-outline"
                        size={13}
                        color={colors.primary[600]}
                      />
                      <Typography className="text-[10px] font-semibold text-primary-600">
                        Sincronizado en tu cuenta
                      </Typography>
                    </View>
                  </View>
                  <View className="gap-2">
                    {ACCENT_LIST.map((item) => {
                      const isSelected = accent === item.id;
                      const surfaceSwatch = isDark
                        ? item.darkSurface
                        : item.lightSurface;
                      return (
                        <Pressable
                          key={item.id}
                          onPress={() => setAccentTheme(item.id)}
                          className={`flex-row items-center justify-between p-3 rounded-2xl border ${
                            isSelected
                              ? "bg-primary-600/15 border-primary-600"
                              : "bg-surface-900 border-surface-600/60 active:opacity-80"
                          }`}
                        >
                          <View className="flex-row items-center gap-3 flex-1 mr-2">
                            {/* Muestra combinada: Fondo/Card + Acento */}
                            <View
                              className="w-11 h-11 rounded-2xl items-center justify-center border border-surface-500"
                              style={{ backgroundColor: surfaceSwatch }}
                            >
                              <View
                                className="w-7 h-7 rounded-full items-center justify-center border border-white/40"
                                style={{ backgroundColor: item.preview }}
                              >
                                {isSelected && (
                                  <MaterialCommunityIcons
                                    name="check"
                                    size={15}
                                    color="#ffffff"
                                  />
                                )}
                              </View>
                            </View>
                            <View className="flex-1">
                              <Typography className="text-sm font-semibold text-text-primary">
                                {item.label}
                              </Typography>
                              <Typography
                                variant="caption"
                                muted
                                className="text-[11px]"
                              >
                                {item.desc}
                              </Typography>
                            </View>
                          </View>
                          {isSelected && (
                            <View className="px-2.5 py-0.5 rounded-full bg-primary-600">
                              <Typography className="text-[10px] font-bold text-white">
                                Activo
                              </Typography>
                            </View>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </>
            )}

            {activeSection === "tabs" && (
              <>
                <View className="bg-primary-600/10 border border-primary-600/30 p-3 rounded-2xl flex-row items-center gap-2.5">
                  <MaterialCommunityIcons
                    name="gesture-swipe-right"
                    size={20}
                    color={colors.primary[600]}
                  />
                  <Typography
                    variant="caption"
                    className="text-xs text-text-primary flex-1"
                  >
                    Todas las secciones están siempre accesibles deslizando de
                    izquierda a derecha en el Sidebar. Aquí eliges cuáles fijar
                    abajo.
                  </Typography>
                </View>

                {/* Estilo de etiquetas */}
                <View className="bg-surface-900 p-3.5 rounded-2xl border border-surface-600/60 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2.5 flex-1 mr-2">
                    <MaterialCommunityIcons
                      name="format-text"
                      size={18}
                      color={colors.primary[600]}
                    />
                    <View className="flex-1">
                      <Typography className="text-sm font-semibold text-text-primary">
                        Mostrar nombres de pestañas
                      </Typography>
                      <Typography
                        variant="caption"
                        muted
                        className="text-[11px]"
                      >
                        Desactívalo para una barra inferior minimalista solo con
                        iconos
                      </Typography>
                    </View>
                  </View>
                  <Switch
                    value={showTabLabels}
                    onValueChange={setShowTabLabels}
                    trackColor={{
                      false: colors.surface[600],
                      true: colors.primary[600],
                    }}
                    thumbColor={colors.white}
                  />
                </View>

                {/* Lista de pestañas activables */}
                <View className="gap-2">
                  <Typography
                    variant="caption"
                    className="font-semibold uppercase tracking-wider text-text-secondary px-1"
                  >
                    Pestañas en la barra inferior
                  </Typography>

                  {/* Inicio siempre fijo */}
                  <View className="bg-surface-900/60 p-3 rounded-2xl border border-surface-600/40 flex-row items-center justify-between opacity-75">
                    <View className="flex-row items-center gap-3">
                      <View className="w-8 h-8 rounded-xl bg-primary-600/15 items-center justify-center">
                        <MaterialCommunityIcons
                          name="view-dashboard-outline"
                          size={18}
                          color={colors.primary[600]}
                        />
                      </View>
                      <View>
                        <Typography className="text-sm font-semibold text-text-primary">
                          Inicio (Dashboard)
                        </Typography>
                        <Typography
                          variant="caption"
                          muted
                          className="text-[11px]"
                        >
                          Pestaña principal fija
                        </Typography>
                      </View>
                    </View>
                    <View className="px-2 py-0.5 rounded-full bg-surface-700">
                      <Typography variant="caption" className="text-[10px]">
                        Fija
                      </Typography>
                    </View>
                  </View>

                  {TAB_CONFIG_ITEMS.map((item) => {
                    const isVisible = visibleTabs[item.id];
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => toggleTabVisibility(item.id)}
                        className="bg-surface-900 p-3 rounded-2xl border border-surface-600/60 flex-row items-center justify-between active:opacity-80"
                      >
                        <View className="flex-row items-center gap-3 flex-1 mr-2">
                          <View className="w-8 h-8 rounded-xl bg-primary-600/15 items-center justify-center">
                            <MaterialCommunityIcons
                              name={item.icon}
                              size={18}
                              color={colors.primary[600]}
                            />
                          </View>
                          <View className="flex-1">
                            <View className="flex-row items-center gap-1.5">
                              <Typography className="text-sm font-semibold text-text-primary">
                                {item.label}
                              </Typography>
                              {item.badge && (
                                <View className="px-1.5 py-0.5 rounded-md bg-primary-600/15">
                                  <Typography className="text-[9px] font-bold text-primary-600">
                                    {item.badge}
                                  </Typography>
                                </View>
                              )}
                            </View>
                            <Typography
                              variant="caption"
                              muted
                              className="text-[11px]"
                            >
                              {item.desc}
                            </Typography>
                          </View>
                        </View>
                        <Switch
                          value={isVisible}
                          onValueChange={() => toggleTabVisibility(item.id)}
                          trackColor={{
                            false: colors.surface[600],
                            true: colors.primary[600],
                          }}
                          thumbColor={colors.white}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            {activeSection === "extras" && (
              <>
                {/* Modo Privacidad */}
                <View className="gap-2">
                  <Typography
                    variant="caption"
                    className="font-semibold uppercase tracking-wider text-text-secondary px-1"
                  >
                    Privacidad y Moneda
                  </Typography>

                  <View className="bg-surface-900 p-3.5 rounded-2xl border border-surface-600/60 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3 flex-1 mr-2">
                      <View className="w-8 h-8 rounded-xl bg-primary-600/15 items-center justify-center">
                        <MaterialCommunityIcons
                          name={privacyMode ? "eye-off-outline" : "eye-outline"}
                          size={18}
                          color={colors.primary[600]}
                        />
                      </View>
                      <View className="flex-1">
                        <Typography className="text-sm font-semibold text-text-primary">
                          Modo Privacidad (Ocultar saldos)
                        </Typography>
                        <Typography
                          variant="caption"
                          muted
                          className="text-[11px]"
                        >
                          Enmascara tu patrimonio y saldos ($ ••••••) en público
                        </Typography>
                      </View>
                    </View>
                    <Switch
                      value={privacyMode}
                      onValueChange={setPrivacyMode}
                      trackColor={{
                        false: colors.surface[600],
                        true: colors.primary[600],
                      }}
                      thumbColor={colors.white}
                    />
                  </View>

                  {/* Moneda Preferida */}
                  <View className="bg-surface-900 p-3.5 rounded-2xl border border-surface-600/60 gap-2.5">
                    <View className="flex-row items-center gap-2.5">
                      <MaterialCommunityIcons
                        name="currency-usd"
                        size={18}
                        color={colors.primary[600]}
                      />
                      <Typography className="text-sm font-semibold text-text-primary">
                        Moneda preferida por defecto
                      </Typography>
                    </View>
                    <View className="flex-row gap-2">
                      {CURRENCIES.map((cur) => {
                        const isSel = defaultCurrency === cur;
                        return (
                          <Pressable
                            key={cur}
                            onPress={() => setDefaultCurrency(cur)}
                            className={`flex-1 py-2 rounded-xl border items-center ${
                              isSel
                                ? "bg-primary-600 border-primary-600"
                                : "bg-surface-800 border-surface-600"
                            }`}
                          >
                            <Typography
                              className={`text-xs font-bold ${
                                isSel ? "text-white" : "text-text-primary"
                              }`}
                            >
                              {cur}
                            </Typography>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>

                {/* Módulos visibles en el Inicio */}
                <View className="gap-2">
                  <Typography
                    variant="caption"
                    className="font-semibold uppercase tracking-wider text-text-secondary px-1"
                  >
                    Secciones visibles en Inicio
                  </Typography>

                  {DASHBOARD_SECTION_ITEMS.map((sec) => {
                    const active = dashboardSections[sec.id];
                    return (
                      <View
                        key={sec.id}
                        className="bg-surface-900 p-3 rounded-2xl border border-surface-600/60 flex-row items-center justify-between"
                      >
                        <View className="flex-row items-center gap-2.5 flex-1 mr-2">
                          <MaterialCommunityIcons
                            name={sec.icon}
                            size={18}
                            color={colors.primary[600]}
                          />
                          <Typography className="text-sm font-medium text-text-primary flex-1">
                            {sec.label}
                          </Typography>
                        </View>
                        <Switch
                          value={active}
                          onValueChange={() => toggleDashboardSection(sec.id)}
                          trackColor={{
                            false: colors.surface[600],
                            true: colors.primary[600],
                          }}
                          thumbColor={colors.white}
                        />
                      </View>
                    );
                  })}
                </View>

                <View className="pt-1">
                  <Button
                    title="Restaurar personalización por defecto"
                    variant="secondary"
                    onPress={() => {
                      setAccentTheme("crimson");
                      resetCustomization();
                    }}
                  />
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
