import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";
import { AppSidebarWrapper } from "@/components/navigation/AppSidebar";

export default function TabLayout() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const visibleTabs = useThemeStore((s) => s.visibleTabs);
  const showTabLabels = useThemeStore((s) => s.showTabLabels);

  const bottomPadding = Math.max(insets.bottom, 10);
  const tabHeight = (showTabLabels ? 60 : 52) + bottomPadding;

  return (
    <AppSidebarWrapper>
      <Tabs
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.surface[900] },
          tabBarShowLabel: showTabLabels,
          tabBarStyle: {
            backgroundColor: colors.surface[800],
            borderTopColor: colors.surface[600],
            borderTopWidth: 1,
            height: tabHeight,
            paddingBottom: bottomPadding,
            paddingTop: 6,
          },
          tabBarActiveTintColor: colors.primary[500],
          tabBarInactiveTintColor: colors.text.muted,
          tabBarLabelStyle: {
            fontFamily: "Inter_500Medium",
            fontSize: 11,
            marginTop: 2,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Inicio",
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="view-dashboard"
                size={size}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="accounts"
          options={{
            title: "Cuentas",
            tabBarItemStyle: visibleTabs.accounts
              ? undefined
              : { display: "none" },
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="wallet"
                size={size}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="calendar"
          options={{
            title: "Calendario",
            tabBarItemStyle: visibleTabs.calendar
              ? undefined
              : { display: "none" },
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="calendar-month"
                size={size}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="simulator"
          options={{
            title: "Simulador",
            tabBarItemStyle: visibleTabs.simulator
              ? undefined
              : { display: "none" },
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="calculator-variant"
                size={size}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="reports"
          options={{
            title: "Reportes",
            tabBarItemStyle: visibleTabs.reports
              ? undefined
              : { display: "none" },
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="chart-pie"
                size={size}
                color={color as string}
              />
            ),
          }}
        />
        {/* Vistas del Sidebar (ocultas en la barra inferior por defecto, pero 100% navegables y activables en Personalización) */}
        <Tabs.Screen
          name="budgets"
          options={{
            title: "Presupuestos",
            tabBarItemStyle: visibleTabs.budgets
              ? undefined
              : { display: "none" },
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="chart-arc"
                size={size}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="goals"
          options={{
            title: "Metas",
            tabBarItemStyle: visibleTabs.goals
              ? undefined
              : { display: "none" },
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="piggy-bank"
                size={size}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="categories"
          options={{
            title: "Categorías",
            tabBarItemStyle: { display: "none" },
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="shape"
                size={size}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="activity"
          options={{
            title: "Actividad",
            tabBarItemStyle: { display: "none" },
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="history"
                size={size}
                color={color as string}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="networth"
          options={{
            title: "Patrimonio",
            tabBarItemStyle: { display: "none" },
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons
                name="chart-areaspline"
                size={size}
                color={color as string}
              />
            ),
          }}
        />
      </Tabs>
    </AppSidebarWrapper>
  );
}
