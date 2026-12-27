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
import { accentPalettes, useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";
import { ThemeToggle, Typography } from "@/components/ui";
import { PersonalizationModal } from "@/components/user/PersonalizationModal";

const SCREEN_WIDTH = Dimensions.get("window").width;
const SIDEBAR_WIDTH = Math.min(310, Math.round(SCREEN_WIDTH * 0.82));
const EDGE_SWIPE_ZONE = 44; // Zona izquierda sensible al gesto de deslizar

interface SidebarItem {
  id: string;
  label: string;
  subtitle: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  route: string;
  badge?: string;
}

const EXTRA_NAV_ITEMS: SidebarItem[] = [
  {
    id: "networth",
    label: "Patrimonio e Inversiones",
    subtitle: "Activos, pasivos, inversiones y evolución",
    icon: "chart-areaspline",
    route: "/networth",
    badge: "Nuevo",
  },
  {
    id: "activity",
    label: "Última Actividad",
    subtitle: "Historial completo de movimientos",
    icon: "history",
    route: "/activity",
    badge: "Nuevo",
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
    subtitle: "Fondos reservados y objetivos",
    icon: "piggy-bank-outline",
    route: "/goals",
  },
  {
    id: "categories",
    label: "Categorías",
    subtitle: "Crea tus rubros de gasto e ingreso",
    icon: "shape-outline",
    route: "/categories",
  },
  {
    id: "recurring",
    label: "Automático",
    subtitle: "Gastos e ingresos recurrentes",
    icon: "calendar-sync-outline",
    route: "/recurring",
  },
];

const MAIN_NAV_ITEMS: SidebarItem[] = [
  {
    id: "index",
    label: "Inicio",
    subtitle: "Resumen general y patrimonio",
    icon: "view-dashboard-outline",
    route: "/",
  },
  {
    id: "simulator",
    label: "Simulador de Presupuestos",
    subtitle: "Proyecta gastos y regla 50/30/20",
    icon: "calculator-variant-outline",
    route: "/simulator",
    badge: "Nuevo",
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
    subtitle: "Agenda mensual de vencimientos",
    icon: "calendar-month-outline",
    route: "/calendar",
  },
  {
    id: "reports",
    label: "Reportes",
    subtitle: "Estadísticas mensuales y anuales",
    icon: "chart-pie",
    route: "/reports",
  },
];

export function AppSidebarWrapper({ children }: { children: ReactNode }) {
  const { colors, accent } = useAppTheme();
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
        bounciness: 3,
        speed: 18,
      }),
      Animated.timing(backdropOpacity, {
        toValue: isOpen ? 1 : 0,
        duration: 200,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start();
  }, [isOpen, translateX, backdropOpacity]);

  // Detector de gesto deslizar de izquierda a derecha (para abrir) y derecha a izquierda (para cerrar)
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (evt, gestureState) => {
          const { dx, dy, x0 } = gestureState;
          const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.5;
          if (!isHorizontal) return false;

          const currentlyOpen = useThemeStore.getState().sidebarOpen;

          // Si está cerrado, capturar al deslizar desde el borde izquierdo hacia la derecha
          if (!currentlyOpen) {
            const startX = evt.nativeEvent.pageX - dx;
            const startedNearLeftEdge =
              x0 <= EDGE_SWIPE_ZONE || startX <= EDGE_SWIPE_ZONE;
            return startedNearLeftEdge && dx > 14;
          }

          // Si está abierto, capturar al deslizar hacia la izquierda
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
              setSidebarOpen(true);
            } else {
              setSidebarOpen(false);
              Animated.spring(translateX, {
                toValue: -SIDEBAR_WIDTH,
                useNativeDriver: Platform.OS !== "web",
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
              }).start();
            }
          }
        },
      }),
    [backdropOpacity, setSidebarOpen, translateX],
  );

  const handleNavigate = (route: string) => {
    setSidebarOpen(false);
    router.navigate(route as any);
  };

  const isRouteActive = (route: string) => {
    if (route === "/") return pathname === "/" || pathname === "/index";
    return pathname === route || pathname.startsWith(`${route}/`);
  };

  const currentUser = auth.currentUser;
  const activeAccentDef = accentPalettes[accent] ?? accentPalettes.crimson;

  return (
    <View className="flex-1 bg-surface-900" {...panResponder.panHandlers}>
      {children}

      {/* Franja táctil invisible en el borde izquierdo para facilitar el swipe de izquierda a derecha */}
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

      {/* Fondo oscurecido cuando el Sidebar está abierto */}
      <Animated.View
        pointerEvents={isOpen ? "auto" : "none"}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(0,0,0,0.68)",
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

      {/* Panel del Sidebar Deslizable con fondo sólido predefinido */}
      <Animated.View
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: SIDEBAR_WIDTH,
          transform: [{ translateX }],
          zIndex: 50,
          backgroundColor: colors.surface[800],
          borderRightWidth: 1,
          borderRightColor: colors.surface[500],
          elevation: 24,
          shadowColor: "#000000",
          shadowOffset: { width: 8, height: 0 },
          shadowOpacity: 0.35,
          shadowRadius: 18,
        }}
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
          {/* Cabecera del Sidebar */}
          <View
            style={{ backgroundColor: colors.surface[900] }}
            className="px-4 pt-3 pb-3.5 border-b border-surface-600"
          >
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center gap-2.5">
                <View
                  className="w-9 h-9 rounded-xl overflow-hidden shrink-0"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    overflow: "hidden",
                  }}
                >
                  <Image
                    source={require("../../../assets/icon.png")}
                    className="w-9 h-9 rounded-xl"
                    style={{ width: 36, height: 36 }}
                    resizeMode="contain"
                  />
                </View>
                <View>
                  <Typography variant="h3" className="text-base">
                    UNPO: Finanzas
                  </Typography>
                  <Typography variant="caption" muted className="text-[11px]">
                    Tema: {activeAccentDef.label}
                  </Typography>
                </View>
              </View>
              <Pressable
                onPress={() => setSidebarOpen(false)}
                className="w-8 h-8 rounded-full bg-surface-700 items-center justify-center active:opacity-80"
                accessibilityLabel="Cerrar sidebar"
              >
                <MaterialCommunityIcons
                  name="chevron-left"
                  size={20}
                  color={colors.text.secondary}
                />
              </Pressable>
            </View>

            {currentUser && (
              <View className="flex-row items-center gap-2.5 bg-surface-900 px-3 py-2 rounded-2xl border border-surface-600/60">
                {currentUser.photoURL ? (
                  <Image
                    source={{ uri: currentUser.photoURL }}
                    className="w-8 h-8 rounded-full"
                  />
                ) : (
                  <View className="w-8 h-8 rounded-full bg-primary-600/15 items-center justify-center">
                    <MaterialCommunityIcons
                      name="account"
                      size={18}
                      color={colors.primary[600]}
                    />
                  </View>
                )}
                <View className="flex-1">
                  <Typography
                    className="text-xs font-bold text-text-primary"
                    numberOfLines={1}
                  >
                    {currentUser.displayName || "Mi Cuenta"}
                  </Typography>
                  <Typography
                    variant="caption"
                    muted
                    className="text-[10px]"
                    numberOfLines={1}
                  >
                    {currentUser.email}
                  </Typography>
                </View>
              </View>
            )}
          </View>

          {/* Cuerpo de Navegación del Sidebar */}
          <ScrollView
            className="flex-1"
            contentContainerClassName="px-3 py-3 gap-4"
            showsVerticalScrollIndicator={false}
          >
            {/* Sección Principal del Sidebar: Navegación Extra (Presupuestos, Metas y Automático) */}
            <View className="gap-1.5">
              <View className="flex-row items-center justify-between px-2 mb-0.5">
                <Typography
                  variant="caption"
                  className="font-bold uppercase tracking-wider text-primary-600 text-[11px]"
                >
                  Gestión y Planificación
                </Typography>
                <MaterialCommunityIcons
                  name="star-four-points-outline"
                  size={13}
                  color={colors.primary[600]}
                />
              </View>

              {EXTRA_NAV_ITEMS.map((item) => {
                const active = isRouteActive(item.route);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleNavigate(item.route)}
                    className={`flex-row items-center gap-3 p-3 rounded-2xl border ${
                      active
                        ? "bg-primary-600 border-primary-600"
                        : "bg-surface-900 border-surface-600/60 active:opacity-80"
                    }`}
                  >
                    <View
                      className={`w-9 h-9 rounded-xl items-center justify-center ${
                        active ? "bg-white/20" : "bg-primary-600/15"
                      }`}
                    >
                      <MaterialCommunityIcons
                        name={item.icon}
                        size={20}
                        color={active ? colors.white : colors.primary[600]}
                      />
                    </View>
                    <View className="flex-1">
                      <Typography
                        className={`text-sm font-bold ${
                          active ? "text-white" : "text-text-primary"
                        }`}
                      >
                        {item.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        className={`text-[11px] ${
                          active ? "text-white/80" : "text-text-secondary"
                        }`}
                        numberOfLines={1}
                      >
                        {item.subtitle}
                      </Typography>
                    </View>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={18}
                      color={active ? colors.white : colors.text.muted}
                    />
                  </Pressable>
                );
              })}
            </View>

            {/* Sección Personalización y Privacidad */}
            <View className="gap-1.5">
              <Typography
                variant="caption"
                className="font-semibold uppercase tracking-wider text-text-secondary text-[11px] px-2 mb-0.5"
              >
                Personalización
              </Typography>

              <Pressable
                onPress={() => {
                  setSidebarOpen(false);
                  setPersonalizationOpen(true);
                }}
                className="flex-row items-center gap-3 p-3 rounded-2xl bg-primary-600/10 border border-primary-600/30 active:opacity-80"
              >
                <View className="w-9 h-9 rounded-xl bg-primary-600 items-center justify-center">
                  <MaterialCommunityIcons
                    name="palette-swatch-outline"
                    size={19}
                    color={colors.white}
                  />
                </View>
                <View className="flex-1">
                  <Typography className="text-sm font-bold text-primary-600">
                    Temas, Pestañas y Más
                  </Typography>
                  <Typography
                    variant="caption"
                    className="text-[11px] text-text-secondary"
                  >
                    Colores, barra inferior y módulos
                  </Typography>
                </View>
                <MaterialCommunityIcons
                  name="tune-variant"
                  size={18}
                  color={colors.primary[600]}
                />
              </Pressable>

              <Pressable
                onPress={togglePrivacyMode}
                className="flex-row items-center justify-between px-3 py-2.5 rounded-2xl bg-surface-900 border border-surface-600/60 active:opacity-80"
              >
                <View className="flex-row items-center gap-2.5">
                  <MaterialCommunityIcons
                    name={privacyMode ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={colors.primary[600]}
                  />
                  <Typography className="text-xs font-semibold text-text-primary">
                    {privacyMode
                      ? "Saldos ocultos"
                      : "Ocultar saldos en pantalla"}
                  </Typography>
                </View>
                <View
                  className={`px-2 py-0.5 rounded-full ${
                    privacyMode ? "bg-primary-600" : "bg-surface-700"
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

            {/* Sección Accesos Rápidos a Pestañas */}
            <View className="gap-1">
              <Typography
                variant="caption"
                className="font-semibold uppercase tracking-wider text-text-secondary text-[11px] px-2 mb-0.5"
              >
                Vistas Principales
              </Typography>

              {MAIN_NAV_ITEMS.map((item) => {
                const active = isRouteActive(item.route);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleNavigate(item.route)}
                    className={`flex-row items-center gap-3 px-3 py-2.5 rounded-2xl ${
                      active ? "bg-primary-600/15" : "active:bg-surface-700/60"
                    }`}
                  >
                    <MaterialCommunityIcons
                      name={item.icon}
                      size={19}
                      color={
                        active ? colors.primary[600] : colors.text.secondary
                      }
                    />
                    <Typography
                      className={`text-xs flex-1 ${
                        active
                          ? "font-bold text-primary-600"
                          : "font-medium text-text-primary"
                      }`}
                    >
                      {item.label}
                    </Typography>
                    {item.badge && (
                      <View className="px-2 py-0.5 rounded-full bg-primary-600">
                        <Typography className="text-[9px] font-bold text-white">
                          {item.badge}
                        </Typography>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          {/* Pie del Sidebar */}
          <View
            style={{ backgroundColor: colors.surface[900] }}
            className="px-4 pt-3 pb-1 border-t border-surface-600 gap-2"
          >
            <ThemeToggle />
            <View className="flex-row items-center justify-center gap-1.5 pt-1">
              <MaterialCommunityIcons
                name="gesture-swipe-right"
                size={14}
                color={colors.text.muted}
              />
              <Typography variant="caption" muted className="text-[10px]">
                Desliza de izquierda a derecha para abrir
              </Typography>
            </View>
          </View>
        </View>
      </Animated.View>

      {/* Modal de Personalización Global */}
      <PersonalizationModal
        visible={personalizationOpen}
        onClose={() => setPersonalizationOpen(false)}
      />
    </View>
  );
}
