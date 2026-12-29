import React, { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Animated,
  Dimensions,
  Image,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, usePathname } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { auth } from "@/lib/firebase";
import { hapticLight, hapticSelection } from "@/lib/haptics";
import { accentPalettes, useAppTheme } from "@/theme/useAppTheme";
import { getElevation } from "@/theme/tokens";
import { useThemeStore } from "@/store/theme.store";
import { ThemeToggle, Typography } from "@/components/ui";
import { PersonalizationModal } from "@/components/user/PersonalizationModal";
import { useErrorAdminAccess } from "@/hooks/useErrorLogs";

const SCREEN_WIDTH = Dimensions.get("window").width;
const SIDEBAR_WIDTH = Math.min(308, Math.round(SCREEN_WIDTH * 0.82));
const EDGE_SWIPE_ZONE = 40;

interface SidebarItem {
  id: string;
  label: string;
  subtitle: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  route: string;
}

const EXTRA_NAV_ITEMS: SidebarItem[] = [
  {
    id: "activity",
    label: "Movimientos",
    subtitle: "Historial, búsqueda y filtros",
    icon: "swap-vertical-bold",
    route: "/activity",
  },
  {
    id: "budgets",
    label: "Presupuestos",
    subtitle: "Límites mensuales por categoría",
    icon: "chart-arc",
    route: "/budgets",
  },
  {
    id: "goals",
    label: "Metas de Ahorro",
    subtitle: "Objetivos y fondos reservados",
    icon: "piggy-bank-outline",
    route: "/goals",
  },
  {
    id: "networth",
    label: "Patrimonio e Inversiones",
    subtitle: "Activos, pasivos y evolución",
    icon: "chart-areaspline",
    route: "/networth",
  },
  {
    id: "automation",
    label: "Automatización de movimientos",
    subtitle: "Lector de notificaciones financieras",
    icon: "bell-badge-outline",
    route: "/automation",
  },
  {
    id: "recurring",
    label: "Automático",
    subtitle: "Gastos e ingresos recurrentes",
    icon: "calendar-sync-outline",
    route: "/recurring",
  },
  {
    id: "categories",
    label: "Categorías",
    subtitle: "Rubros personalizados",
    icon: "shape-outline",
    route: "/categories",
  },
];

const MAIN_NAV_ITEMS: SidebarItem[] = [
  {
    id: "index",
    label: "Inicio",
    subtitle: "Resumen general",
    icon: "home-variant-outline",
    route: "/",
  },
  {
    id: "accounts",
    label: "Cuentas y Tarjetas",
    subtitle: "Saldos, cuotas y resúmenes",
    icon: "wallet-outline",
    route: "/accounts",
  },
  {
    id: "calendar",
    label: "Calendario",
    subtitle: "Vencimientos y agenda",
    icon: "calendar-month-outline",
    route: "/calendar",
  },
  {
    id: "simulator",
    label: "Simulador",
    subtitle: "Proyección 50/30/20",
    icon: "calculator-variant-outline",
    route: "/simulator",
  },
  {
    id: "reports",
    label: "Reportes",
    subtitle: "Estadísticas y tendencias",
    icon: "chart-donut",
    route: "/reports",
  },
];

export function AppSidebarWrapper({ children }: { children: ReactNode }) {
  const { colors, accent, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  const isOpen = useThemeStore((s) => s.sidebarOpen);
  const setSidebarOpen = useThemeStore((s) => s.setSidebarOpen);
  const personalizationOpen = useThemeStore((s) => s.personalizationOpen);
  const setPersonalizationOpen = useThemeStore((s) => s.setPersonalizationOpen);
  const privacyMode = useThemeStore((s) => s.privacyMode);
  const togglePrivacyMode = useThemeStore((s) => s.togglePrivacyMode);

  const [translateX] = useState(() => new Animated.Value(-SIDEBAR_WIDTH));
  const [backdropOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.parallel([
      Animated.spring(translateX, {
        toValue: isOpen ? 0 : -SIDEBAR_WIDTH,
        useNativeDriver: Platform.OS !== "web",
        bounciness: 0,
        speed: 22,
      }),
      Animated.timing(backdropOpacity, {
        toValue: isOpen ? 1 : 0,
        duration: 180,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start();
  }, [isOpen, translateX, backdropOpacity]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (evt, gestureState) => {
          const { dx, dy, x0 } = gestureState;
          const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.5;
          if (!isHorizontal) return false;

          const currentlyOpen = useThemeStore.getState().sidebarOpen;
          if (!currentlyOpen) {
            const startX = evt.nativeEvent.pageX - dx;
            const startedNearLeftEdge =
              x0 <= EDGE_SWIPE_ZONE || startX <= EDGE_SWIPE_ZONE;
            return startedNearLeftEdge && dx > 14;
          }
          return currentlyOpen && dx < -14;
        },
        onPanResponderMove: (_evt, gestureState) => {
          const currentlyOpen = useThemeStore.getState().sidebarOpen;
          if (!currentlyOpen) {
            const nextX = Math.min(
              0,
              Math.max(-SIDEBAR_WIDTH, -SIDEBAR_WIDTH + gestureState.dx),
            );
            translateX.setValue(nextX);
            backdropOpacity.setValue((SIDEBAR_WIDTH + nextX) / SIDEBAR_WIDTH);
          } else {
            const nextX = Math.max(
              -SIDEBAR_WIDTH,
              Math.min(0, gestureState.dx),
            );
            translateX.setValue(nextX);
            backdropOpacity.setValue((SIDEBAR_WIDTH + nextX) / SIDEBAR_WIDTH);
          }
        },
        onPanResponderRelease: (_evt, gestureState) => {
          const { dx, vx } = gestureState;
          const currentlyOpen = useThemeStore.getState().sidebarOpen;
          if (!currentlyOpen) {
            if (dx > SIDEBAR_WIDTH * 0.25 || vx > 0.45) {
              hapticLight();
              setSidebarOpen(true);
            } else {
              setSidebarOpen(false);
              Animated.spring(translateX, {
                toValue: -SIDEBAR_WIDTH,
                useNativeDriver: Platform.OS !== "web",
                bounciness: 0,
                speed: 22,
              }).start();
            }
          } else {
            if (dx < -SIDEBAR_WIDTH * 0.22 || vx < -0.45) {
              setSidebarOpen(false);
            } else {
              setSidebarOpen(true);
              Animated.spring(translateX, {
                toValue: 0,
                useNativeDriver: Platform.OS !== "web",
                bounciness: 0,
                speed: 22,
              }).start();
            }
          }
        },
      }),
    [backdropOpacity, setSidebarOpen, translateX],
  );

  const handleNavigate = (route: string) => {
    hapticSelection();
    setSidebarOpen(false);
    router.navigate(route as any);
  };

  const isRouteActive = (route: string) => {
    if (route === "/") return pathname === "/" || pathname === "/index";
    return pathname === route || pathname.startsWith(`${route}/`);
  };

  const currentUser = auth.currentUser;
  const activeAccentDef = accentPalettes[accent] ?? accentPalettes.crimson;
  const { isAdmin } = useErrorAdminAccess();

  return (
    <View className="flex-1 bg-surface-900" {...panResponder.panHandlers}>
      {children}

      {!isOpen && (
        <View
          pointerEvents="box-only"
          style={{
            position: "absolute",
            left: 0,
            top: insets.top + 52,
            bottom: 70,
            width: 14,
            zIndex: 30,
          }}
        />
      )}

      {/* Backdrop */}
      <Animated.View
        pointerEvents={isOpen ? "auto" : "none"}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(0,0,0,0.56)",
          opacity: backdropOpacity,
          zIndex: 40,
        }}
      >
        <Pressable
          className="flex-1"
          onPress={() => setSidebarOpen(false)}
          accessibilityLabel="Cerrar menú lateral"
        />
      </Animated.View>

      {/* Panel lateral estilo Linear/Apple */}
      <Animated.View
        style={[
          {
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: SIDEBAR_WIDTH,
            transform: [{ translateX }],
            zIndex: 50,
            backgroundColor: colors.surface[800],
            borderRightWidth: 0.75,
            borderRightColor: colors.surface[600],
          },
          getElevation("modal", isDark),
        ]}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.surface[800],
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          }}
          className="flex-1 justify-between"
        >
          {/* Header */}
          <View className="px-4 pt-2 pb-3.5 border-b border-surface-600/70">
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center gap-2.5">
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    overflow: "hidden",
                    borderCurve: "continuous",
                  }}
                >
                  <Image
                    source={require("../../../assets/icon.png")}
                    style={{ width: 34, height: 34 }}
                    resizeMode="contain"
                  />
                </View>
                <View>
                  <Typography variant="h3" className="text-[15px]">
                    UNPO Finanzas
                  </Typography>
                  <Typography variant="caption" muted className="text-[11px]">
                    {activeAccentDef.label}
                  </Typography>
                </View>
              </View>
              <Pressable
                onPress={() => setSidebarOpen(false)}
                hitSlop={8}
                className="w-8 h-8 rounded-full bg-surface-700 items-center justify-center active:opacity-75"
                accessibilityLabel="Cerrar sidebar"
              >
                <MaterialCommunityIcons
                  name="chevron-left"
                  size={19}
                  color={colors.text.secondary}
                />
              </Pressable>
            </View>

            {currentUser && (
              <View
                className="flex-row items-center gap-2.5 bg-surface-900 px-3 py-2 rounded-[14px] border border-surface-600/60"
                style={{ borderCurve: "continuous" }}
              >
                {currentUser.photoURL ? (
                  <Image
                    source={{ uri: currentUser.photoURL }}
                    className="w-8 h-8 rounded-full"
                  />
                ) : (
                  <View className="w-8 h-8 rounded-full bg-primary-600/12 items-center justify-center">
                    <MaterialCommunityIcons
                      name="account"
                      size={17}
                      color={colors.primary[600]}
                    />
                  </View>
                )}
                <View className="flex-1 min-w-0">
                  <Typography
                    className="text-xs font-semibold text-text-primary"
                    numberOfLines={1}
                  >
                    {currentUser.displayName || "Mi Cuenta"}
                  </Typography>
                  <Typography
                    variant="caption"
                    muted
                    className="text-[10.5px]"
                    numberOfLines={1}
                  >
                    {currentUser.email}
                  </Typography>
                </View>
              </View>
            )}
          </View>

          {/* Cuerpo */}
          <ScrollView
            className="flex-1"
            contentContainerClassName="px-3 py-3 gap-5"
            showsVerticalScrollIndicator={false}
          >
            {/* Gestión y Planificación */}
            <View className="gap-1">
              <Typography variant="label" muted className="px-2.5 mb-1">
                Gestión y Planificación
              </Typography>

              {EXTRA_NAV_ITEMS.map((item) => {
                const active = isRouteActive(item.route);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleNavigate(item.route)}
                    className={`flex-row items-center gap-3 px-2.5 py-2.5 rounded-[14px] ${
                      active
                        ? "bg-primary-600/12"
                        : "active:bg-surface-700/70"
                    }`}
                    style={{ borderCurve: "continuous" }}
                  >
                    <View
                      className={`w-9 h-9 rounded-[11px] items-center justify-center ${
                        active ? "bg-primary-600" : "bg-surface-700/90"
                      }`}
                      style={{ borderCurve: "continuous" }}
                    >
                      <MaterialCommunityIcons
                        name={item.icon}
                        size={18}
                        color={active ? colors.white : colors.text.secondary}
                      />
                    </View>
                    <View className="flex-1 min-w-0">
                      <Typography
                        className={`text-[13.5px] ${
                          active
                            ? "font-semibold text-primary-600"
                            : "font-medium text-text-primary"
                        }`}
                        numberOfLines={1}
                      >
                        {item.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        muted
                        className="text-[11px]"
                        numberOfLines={1}
                      >
                        {item.subtitle}
                      </Typography>
                    </View>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={16}
                      color={active ? colors.primary[600] : colors.text.muted}
                    />
                  </Pressable>
                );
              })}
            </View>

            {/* Personalización rápida */}
            <View className="gap-1.5">
              <Typography variant="label" muted className="px-2.5 mb-0.5">
                Preferencias
              </Typography>

              <Pressable
                onPress={() => {
                  hapticSelection();
                  setSidebarOpen(false);
                  setPersonalizationOpen(true);
                }}
                className="flex-row items-center gap-3 px-2.5 py-2.5 rounded-[14px] bg-primary-600/10 border border-primary-600/20 active:opacity-80"
                style={{ borderCurve: "continuous" }}
              >
                <View
                  className="w-9 h-9 rounded-[11px] bg-primary-600 items-center justify-center"
                  style={{ borderCurve: "continuous" }}
                >
                  <MaterialCommunityIcons
                    name="palette-swatch-outline"
                    size={18}
                    color={colors.white}
                  />
                </View>
                <View className="flex-1">
                  <Typography className="text-[13px] font-semibold text-primary-600">
                    Temas y Personalización
                  </Typography>
                  <Typography variant="caption" muted className="text-[11px]">
                    Colores, pestañas y widgets
                  </Typography>
                </View>
                <MaterialCommunityIcons
                  name="tune-variant"
                  size={17}
                  color={colors.primary[600]}
                />
              </Pressable>

              <Pressable
                onPress={() => {
                  hapticSelection();
                  togglePrivacyMode();
                }}
                className="flex-row items-center justify-between px-3 py-2.5 rounded-[14px] bg-surface-700/60 active:opacity-80"
                style={{ borderCurve: "continuous" }}
              >
                <View className="flex-row items-center gap-2.5">
                  <MaterialCommunityIcons
                    name={privacyMode ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={colors.text.secondary}
                  />
                  <Typography className="text-xs font-medium text-text-primary">
                    {privacyMode ? "Saldos ocultos" : "Modo privacidad"}
                  </Typography>
                </View>
                <View
                  className={`px-2 py-0.5 rounded-full ${
                    privacyMode ? "bg-primary-600" : "bg-surface-600"
                  }`}
                >
                  <Typography
                    className={`text-[10px] font-bold ${
                      privacyMode ? "text-white" : "text-text-secondary"
                    }`}
                  >
                    {privacyMode ? "ON" : "OFF"}
                  </Typography>
                </View>
              </Pressable>
            </View>

            {/* Acceso exclusivo de administrador */}
            {isAdmin && (
              <View className="gap-1">
                <Typography variant="label" muted className="px-2.5 mb-0.5">
                  Administración
                </Typography>
                <Pressable
                  onPress={() => handleNavigate("/admin/errors")}
                  className="flex-row items-center gap-3 px-2.5 py-2.5 rounded-[14px] bg-danger-500/10 border border-danger-500/20 active:opacity-80"
                  style={{ borderCurve: "continuous" }}
                >
                  <View
                    className="w-9 h-9 rounded-[11px] bg-danger-500/15 items-center justify-center"
                    style={{ borderCurve: "continuous" }}
                  >
                    <MaterialCommunityIcons
                      name="bug-check-outline"
                      size={18}
                      color={colors.danger[500]}
                    />
                  </View>
                  <View className="flex-1">
                    <Typography className="text-[13px] font-semibold text-danger-600">
                      Panel de errores
                    </Typography>
                    <Typography variant="caption" muted className="text-[11px]">
                      Incidentes de todos los usuarios
                    </Typography>
                  </View>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={16}
                    color={colors.danger[500]}
                  />
                </Pressable>
              </View>
            )}

            {/* Vistas Principales */}
            <View className="gap-0.5">
              <Typography variant="label" muted className="px-2.5 mb-1">
                Navegación Principal
              </Typography>

              {MAIN_NAV_ITEMS.map((item) => {
                const active = isRouteActive(item.route);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleNavigate(item.route)}
                    className={`flex-row items-center gap-3 px-3 py-2 rounded-[12px] ${
                      active ? "bg-primary-600/12" : "active:bg-surface-700/60"
                    }`}
                    style={{ borderCurve: "continuous" }}
                  >
                    <MaterialCommunityIcons
                      name={item.icon}
                      size={18}
                      color={
                        active ? colors.primary[600] : colors.text.secondary
                      }
                    />
                    <Typography
                      className={`text-[13px] flex-1 ${
                        active
                          ? "font-semibold text-primary-600"
                          : "font-medium text-text-primary"
                      }`}
                    >
                      {item.label}
                    </Typography>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          {/* Footer */}
          <View className="px-4 pt-3 pb-1 border-t border-surface-600/70 gap-2">
            <ThemeToggle />
          </View>
        </View>
      </Animated.View>

      <PersonalizationModal
        visible={personalizationOpen}
        onClose={() => setPersonalizationOpen(false)}
      />
    </View>
  );
}
