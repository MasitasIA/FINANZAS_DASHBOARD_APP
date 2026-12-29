import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";
import { hapticSelection } from "@/lib/haptics";
import { AppSidebarWrapper } from "@/components/navigation/AppSidebar";

function TabIcon({
  name,
  activeName,
  focused,
  color,
  activeBg,
}: {
  name: keyof typeof MaterialCommunityIcons.glyphMap;
  activeName: keyof typeof MaterialCommunityIcons.glyphMap;
  focused: boolean;
  color: string;
  activeBg: string;
}) {
  return (
    <View
      className="items-center justify-center rounded-full"
      style={{
        width: 44,
        height: 28,
        backgroundColor: focused ? activeBg : "transparent",
      }}
    >
      <MaterialCommunityIcons
        name={focused ? activeName : name}
        size={21}
        color={color}
      />
    </View>
  );
}

export default function TabLayout() {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const visibleTabs = useThemeStore((s) => s.visibleTabs);
  const showTabLabels = useThemeStore((s) => s.showTabLabels);

  const bottomPadding = Math.max(insets.bottom, Platform.OS === "ios" ? 10 : 8);
  const tabHeight = (showTabLabels ? 62 : 52) + bottomPadding;
  const activePillBg = isDark
    ? `${colors.primary[500]}24`
    : `${colors.primary[600]}14`;

  return (
    <AppSidebarWrapper>
      <Tabs
        screenListeners={{
          tabPress: () => {
            hapticSelection();
          },
        }}
        screenOptions={{
          headerShown: false,
          animation: "none",
          sceneStyle: { backgroundColor: colors.surface[900] },
          tabBarShowLabel: showTabLabels,
          tabBarStyle: {
            backgroundColor: colors.surface[800],
            borderTopColor: colors.surface[600],
            borderTopWidth: 0.75,
            height: tabHeight,
            paddingBottom: bottomPadding,
            paddingTop: 6,
            elevation: 0,
          },
          tabBarActiveTintColor: colors.primary[600],
          tabBarInactiveTintColor: colors.text.muted,
          tabBarLabelStyle: {
            fontFamily: "Inter_600SemiBold",
            fontSize: 10.5,
            marginTop: 2,
            letterSpacing: 0.1,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Inicio",
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="home-variant-outline"
                activeName="home-variant"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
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
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="wallet-outline"
                activeName="wallet"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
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
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="calendar-month-outline"
                activeName="calendar-month"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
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
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="calculator-variant-outline"
                activeName="calculator-variant"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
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
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="chart-donut"
                activeName="chart-pie"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
              />
            ),
          }}
        />
        {/* Vistas del Sidebar (ocultas en la barra inferior por defecto, activables en Personalización) */}
        <Tabs.Screen
          name="budgets"
          options={{
            title: "Presupuestos",
            tabBarItemStyle: visibleTabs.budgets
              ? undefined
              : { display: "none" },
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="chart-arc"
                activeName="chart-arc"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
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
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="piggy-bank-outline"
                activeName="piggy-bank"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="categories"
          options={{
            title: "Categorías",
            tabBarItemStyle: { display: "none" },
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="shape-outline"
                activeName="shape"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="activity"
          options={{
            title: "Actividad",
            tabBarItemStyle: { display: "none" },
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="history"
                activeName="history"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="networth"
          options={{
            title: "Patrimonio",
            tabBarItemStyle: { display: "none" },
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="chart-areaspline"
                activeName="chart-areaspline"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="automation"
          options={{
            title: "Automatización",
            tabBarItemStyle: { display: "none" },
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name="bell-badge-outline"
                activeName="bell-badge"
                focused={focused}
                color={color as string}
                activeBg={activePillBg}
              />
            ),
          }}
        />
      </Tabs>
    </AppSidebarWrapper>
  );
}
