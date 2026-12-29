import "../global.css";
import { useAppTheme } from "@/theme/useAppTheme";
import { ThemeProvider, ThemeSync } from "@/theme/ThemeProvider";
import { useThemeStore } from "@/store/theme.store";

import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { NavigationBar } from "expo-navigation-bar";
import { Stack, router, usePathname, useSegments } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as Updates from "expo-updates";
import { onAuthStateChanged, type User } from "firebase/auth";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  type AppStateStatus,
  Platform,
  Pressable,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { RecurringAutoProcessor } from "@/components/recurring/RecurringAutoProcessor";
import { NotificationAutoProcessor } from "@/components/automation/NotificationAutoProcessor";
import {
  AppErrorBoundary,
  OfflineBanner,
  ToastHost,
  Typography,
} from "@/components/ui";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import {
  logAppError,
  setCurrentErrorScreen,
} from "@/services/error-logs.service";

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (err, query) => {
      void logAppError({
        error: err,
        severity: "error",
        metadata: { source: "query", queryKey: String(query.queryKey) },
      });
    },
  }),
  mutationCache: new MutationCache({
    onError: (err) => {
      void logAppError({
        error: err,
        severity: "error",
        metadata: { source: "mutation" },
      });
    },
  }),
  defaultOptions: {
    queries: {
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

export default function RootLayout() {
  const [loaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [updateReady, setUpdateReady] = useState(false);
  const lastUidRef = useRef<string | null>(null);
  const segments = useSegments();
  const pathname = usePathname();
  const { colors, isDark } = useAppTheme();
  const themeHydrated = useThemeStore((s) => s.hydrated);

  // Actualizar nombre de pantalla actual para el registro automático de errores
  useEffect(() => {
    setCurrentErrorScreen(pathname);
  }, [pathname]);

  // Capturar errores globales no controlados (Web y React Native)
  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const onWinError = (event: ErrorEvent) => {
        void logAppError({
          error: event.error || event.message,
          severity: "fatal",
          metadata: { source: "window.onerror" },
        });
      };
      const onRejection = (event: PromiseRejectionEvent) => {
        void logAppError({
          error: event.reason,
          severity: "error",
          metadata: { source: "unhandledrejection" },
        });
      };
      window.addEventListener("error", onWinError);
      window.addEventListener("unhandledrejection", onRejection);
      return () => {
        window.removeEventListener("error", onWinError);
        window.removeEventListener("unhandledrejection", onRejection);
      };
    }

    const globalAny = globalThis as any;
    const errorUtils = globalAny?.ErrorUtils;
    if (errorUtils?.getGlobalHandler && errorUtils?.setGlobalHandler) {
      const prevHandler = errorUtils.getGlobalHandler();
      errorUtils.setGlobalHandler((err: unknown, isFatal?: boolean) => {
        void logAppError({
          error: err,
          severity: isFatal ? "fatal" : "error",
          metadata: { source: "ErrorUtils", isFatal: Boolean(isFatal) },
        });
        if (typeof prevHandler === "function") {
          prevHandler(err, isFatal);
        }
      });
      return () => {
        if (typeof prevHandler === "function") {
          errorUtils.setGlobalHandler(prevHandler);
        }
      };
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (loaded && themeHydrated) SplashScreen.hideAsync();
  }, [loaded, themeHydrated]);

  useEffect(() => {
    if (!Updates.isEnabled) return;

    async function checkAndDownloadUpdate() {
      try {
        const res = await Updates.checkForUpdateAsync();
        if (res.isAvailable) {
          await Updates.fetchUpdateAsync();
          setUpdateReady(true);
        }
      } catch {
        // Ignorar errores de red silenciosamente
      }
    }

    checkAndDownloadUpdate();

    const sub = AppState.addEventListener("change", (state: AppStateStatus) => {
      if (state === "active") {
        checkAndDownloadUpdate();
      }
    });

    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured) return;

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      const nextUid = firebaseUser?.uid ?? null;
      if (lastUidRef.current !== nextUid) {
        queryClient.clear();
        lastUidRef.current = nextUid;
      }
      setUser(firebaseUser);
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!loaded || !authReady || !isFirebaseConfigured) return;

    const inLoginScreen = segments[0] === "login";
    if (!user && !inLoginScreen) {
      router.replace("/login");
    } else if (user && inLoginScreen) {
      router.replace("/(tabs)");
    }
  }, [user, authReady, loaded, segments]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    NavigationBar.setHidden(false);
    NavigationBar.setStyle(isDark ? "light" : "dark");
  }, [isDark]);

  if (!loaded || !authReady || !themeHydrated) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <ThemeProvider>
            <View className="flex-1 bg-surface-900 items-center justify-center">
              <ActivityIndicator size="large" color={colors.primary[500]} />
            </View>
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }

  const sharedHeaderOptions = {
    headerShown: true,
    headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.surface[900] },
    headerTintColor: colors.text.primary,
    headerTitleStyle: {
      fontFamily: "Inter_600SemiBold",
      fontSize: 17,
      color: colors.text.primary,
    },
    headerBackButtonDisplayMode: "minimal" as const,
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AppErrorBoundary>
            <QueryClientProvider client={queryClient}>
            <ThemeSync enabled={!isFirebaseConfigured || Boolean(user)} />
            <StatusBar style={isDark ? "light" : "dark"} />
            <NavigationBar style={isDark ? "light" : "dark"} />
            <OfflineBanner />
            <RecurringAutoProcessor
              enabled={!isFirebaseConfigured || Boolean(user)}
            />
            <NotificationAutoProcessor
              enabled={!isFirebaseConfigured || Boolean(user)}
            />
            {updateReady && (
              <View className="bg-primary-600 px-4 pt-10 pb-2.5 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2 flex-1 mr-2">
                  <MaterialCommunityIcons
                    name="cloud-check-outline"
                    size={18}
                    color={colors.white}
                  />
                  <Typography
                    variant="caption"
                    className="text-white font-semibold flex-1"
                  >
                    Nueva versión descargada y lista
                  </Typography>
                </View>
                <Pressable
                  onPress={() => Updates.reloadAsync()}
                  className="bg-white px-3 py-1 rounded-full active:opacity-80"
                >
                  <Typography
                    variant="caption"
                    className="text-primary-600 font-bold"
                  >
                    Actualizar ahora
                  </Typography>
                </Pressable>
              </View>
            )}
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.surface[900] },
              }}
            >
              <Stack.Screen name="login" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen
                name="accounts/[id]"
                options={{
                  ...sharedHeaderOptions,
                  headerTitle: "Cuenta",
                }}
              />
              <Stack.Screen
                name="goals/[id]"
                options={{
                  ...sharedHeaderOptions,
                  headerTitle: "Meta de ahorro",
                }}
              />
              <Stack.Screen
                name="accounts/new"
                options={{
                  ...sharedHeaderOptions,
                  presentation: "modal",
                  headerTitle: "Nueva cuenta",
                }}
              />
              <Stack.Screen
                name="goals/new"
                options={{
                  ...sharedHeaderOptions,
                  presentation: "modal",
                  headerTitle: "Nueva meta",
                }}
              />
              <Stack.Screen
                name="transaction/new"
                options={{
                  ...sharedHeaderOptions,
                  presentation: "modal",
                  headerTitle: "Nuevo movimiento",
                }}
              />
              <Stack.Screen
                name="recurring/index"
                options={{
                  ...sharedHeaderOptions,
                  headerTitle: "Automático",
                }}
              />
              <Stack.Screen
                name="admin/errors"
                options={{
                  ...sharedHeaderOptions,
                  headerTitle: "Panel de errores",
                }}
              />
            </Stack>
            <ToastHost />
          </QueryClientProvider>
          </AppErrorBoundary>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
