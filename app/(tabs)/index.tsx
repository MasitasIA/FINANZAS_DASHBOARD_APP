import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { signOut } from "firebase/auth";
import {
  AnimatedProgressBar,
  Badge,
  Button,
  Card,
  DashboardSkeleton,
  PressableScale,
  SectionHeader,
  SheetModal,
  SparklineChart,
  ThemeToggle,
  Typography,
  type SparklinePoint,
} from "@/components/ui";
import { AccountCard } from "@/components/accounts/AccountCard";
import { GoalCard } from "@/components/goals/GoalCard";
import { UserProfileModal } from "@/components/user/UserProfileModal";
import { useAccounts } from "@/hooks/useAccounts";
import { useGoals, useSystemStats } from "@/hooks/useGoals";
import { useInstallments } from "@/hooks/useInstallments";
import { useRecurringExpenses } from "@/hooks/useRecurringExpenses";
import { useTransactions } from "@/hooks/useTransactions";
import { useBudgets, useSetBudget, useDeleteBudget } from "@/hooks/useBudgets";
import { useCategories } from "@/hooks/useCategories";
import { useErrorAdminAccess } from "@/hooks/useErrorLogs";
import { backupService } from "@/services/backup.service";
import { auth } from "@/lib/firebase";
import { hapticLight, hapticSelection } from "@/lib/haptics";
import { showToast } from "@/store/toast.store";
import {
  formatCurrency,
  formatMoneyInput,
  formatRelativeDate,
  numberToMoneyInput,
  parseMoneyInput,
} from "@/utils/formatters";
import { computeCurrencyMetrics } from "@/utils/financial-metrics";
import type { Currency, IconName } from "@/types";
import appConfig from "../../app.json";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";

function parseTime(dateStr?: string | null): number {
  if (!dateStr) return 0;
  if (dateStr.includes("T")) {
    const t = new Date(dateStr).getTime();
    return isNaN(t) ? 0 : t;
  }
  const iso = `${dateStr.trim().replace(" ", "T")}Z`;
  const t = new Date(iso).getTime();
  if (!isNaN(t)) return t;
  const fallback = new Date(dateStr).getTime();
  return isNaN(fallback) ? 0 : fallback;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(k)),
    sizes.length - 1,
  );
  const val = bytes / Math.pow(k, i);
  return `${val < 10 && i > 0 ? val.toFixed(2) : val.toFixed(1)} ${sizes[i]}`;
}

function formatServerTimeGMT3(ms: number): string {
  const ba = new Date(ms - 3 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const dd = pad(ba.getUTCDate());
  const mm = pad(ba.getUTCMonth() + 1);
  const yyyy = ba.getUTCFullYear();
  const hh = pad(ba.getUTCHours());
  const min = pad(ba.getUTCMinutes());
  const ss = pad(ba.getUTCSeconds());
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
}

export default function DashboardScreen() {
  const { colors } = useAppTheme();
  const toggleSidebar = useThemeStore((s) => s.toggleSidebar);
  const setPersonalizationOpen = useThemeStore((s) => s.setPersonalizationOpen);
  const privacyMode = useThemeStore((s) => s.privacyMode);
  const togglePrivacyMode = useThemeStore((s) => s.togglePrivacyMode);
  const dashboardSections = useThemeStore((s) => s.dashboardSections);

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [selectedCurrency, setSelectedCurrency] = useState<Currency | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const formatAmount = (amount: number, curr: Currency = "ARS") =>
    privacyMode ? `${curr} ••••••` : formatCurrency(amount, curr);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [backupLoading, setBackupLoading] = useState<
    "csv" | "json" | "restore" | null
  >(null);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data: accountsData, isLoading: loadingAccounts } = useAccounts();
  const { data: goalsData, isLoading: loadingGoals } = useGoals();
  const { data: installmentsData } = useInstallments();
  const { data: recurringData, isLoading: loadingRecurring } =
    useRecurringExpenses();
  const { data: transactionsData } = useTransactions({ pageSize: 200 });
  const { data: budgetsData, isLoading: loadingBudgets } = useBudgets();
  const budgets = useMemo(() => budgetsData?.data ?? [], [budgetsData?.data]);
  const { data: categoriesData } = useCategories();
  const allCategories = useMemo(
    () => categoriesData?.data ?? [],
    [categoriesData?.data],
  );
  const expenseCategories = useMemo(
    () =>
      allCategories.filter(
        (c) => c.type === "expense" && c.id !== "cat-balance-adjustment",
      ),
    [allCategories],
  );
  const setBudgetMutation = useSetBudget();
  const deleteBudgetMutation = useDeleteBudget();
  const { isAdmin } = useErrorAdminAccess();

  // Modal para agregar o editar presupuesto
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetCatId, setBudgetCatId] = useState("");
  const [budgetAmountStr, setBudgetAmountStr] = useState("");

  const {
    data: statsData,
    dataUpdatedAt: statsUpdatedAt,
    isLoading: loadingStats,
    refetch: refetchStats,
  } = useSystemStats(showInfoModal);
  const systemStats = statsData?.data;

  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    if (!showInfoModal) return;
    refetchStats();
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [showInfoModal, refetchStats]);

  const liveServerTime = useMemo(() => {
    if (!systemStats?.serverTime) {
      return systemStats?.serverTimeFormatted ?? null;
    }
    const parsedMs = Date.parse(systemStats.serverTime);
    if (isNaN(parsedMs)) {
      return systemStats?.serverTimeFormatted ?? null;
    }
    const elapsedMs =
      statsUpdatedAt > 0 ? Math.max(0, nowTick - statsUpdatedAt) : 0;
    return formatServerTimeGMT3(parsedMs + elapsedMs);
  }, [
    systemStats?.serverTime,
    systemStats?.serverTimeFormatted,
    statsUpdatedAt,
    nowTick,
  ]);

  const appName =
    appConfig.expo.name ?? Constants.expoConfig?.name ?? "UNPO: Finanzas";
  const appVersion =
    appConfig.expo.version ?? Constants.expoConfig?.version ?? "1.0.0";

  async function handleRefresh() {
    setRefreshing(true);
    hapticLight();
    await queryClient.invalidateQueries();
    setRefreshing(false);
  }

  async function handleCheckUpdate() {
    if (!Updates.isEnabled) {
      setUpdateMessage(
        "Ya estás utilizando la versión más reciente disponible.",
      );
      return;
    }
    try {
      setCheckingUpdate(true);
      setUpdateMessage("Buscando nueva versión...");
      const update = await Updates.checkForUpdateAsync();
      if (update.isAvailable) {
        setUpdateMessage("Descargando actualización...");
        await Updates.fetchUpdateAsync();
        setUpdateMessage("Reiniciando con la nueva versión...");
        await Updates.reloadAsync();
      } else {
        setUpdateMessage("Ya tienes la última versión instalada.");
      }
    } catch {
      setUpdateMessage("No se pudo verificar actualizaciones en este momento.");
    } finally {
      setCheckingUpdate(false);
    }
  }

  const accounts = useMemo(
    () => accountsData?.data ?? [],
    [accountsData?.data],
  );
  const goals = useMemo(() => goalsData?.data ?? [], [goalsData?.data]);
  const recurringExpenses = useMemo(
    () => recurringData?.data ?? [],
    [recurringData?.data],
  );
  const transactions = useMemo(
    () => transactionsData?.data ?? [],
    [transactionsData?.data],
  );
  const installments = useMemo(
    () => installmentsData?.data ?? [],
    [installmentsData?.data],
  );

  const categoryMap = useMemo(() => {
    const map: Record<string, { name: string; icon: string; color: string }> = {};
    allCategories.forEach((c) => {
      map[c.id] = { name: c.name, icon: c.icon, color: c.color };
    });
    return map;
  }, [allCategories]);

  const accountMap = useMemo(() => {
    const map: Record<string, { name: string; color: string }> = {};
    accounts.forEach((a) => {
      map[a.id] = { name: a.name, color: a.color };
    });
    return map;
  }, [accounts]);

  async function handleExportCsv() {
    try {
      setBackupLoading("csv");
      setBackupFeedback(null);
      const allTxs = await backupService.fetchAllTransactions();
      await backupService.exportTransactionsCsv(
        allTxs,
        accounts,
        allCategories,
      );
      setBackupFeedback(`Archivo CSV exportado (${allTxs.length} movimientos).`);
      showToast({
        type: "success",
        title: "CSV exportado",
        message: `${allTxs.length} movimientos listos para Excel.`,
      });
    } catch {
      setBackupFeedback("No se pudo exportar el archivo CSV.");
      showToast({ type: "error", title: "Error al exportar CSV" });
    } finally {
      setBackupLoading(null);
    }
  }

  async function handleExportJson() {
    try {
      setBackupLoading("json");
      setBackupFeedback(null);
      const allTxs = await backupService.fetchAllTransactions();
      await backupService.exportJsonBackup({
        version: appVersion,
        exportedAt: new Date().toISOString(),
        accounts,
        transactions: allTxs,
        budgets,
        goals,
        recurringExpenses,
        installments,
      });
      setBackupFeedback(
        `Copia de seguridad JSON generada (${allTxs.length} movimientos).`,
      );
      showToast({ type: "success", title: "Backup JSON generado" });
    } catch {
      setBackupFeedback("No se pudo generar la copia de seguridad JSON.");
      showToast({ type: "error", title: "Error al generar backup" });
    } finally {
      setBackupLoading(null);
    }
  }

  async function handleImportJson() {
    try {
      setBackupLoading("restore");
      setBackupFeedback(null);
      const parsed = await backupService.pickAndValidateBackupFile();
      if (!parsed) {
        setBackupLoading(null);
        return;
      }
      const res = await backupService.restoreJsonBackup(parsed, {
        accounts,
        goals,
        budgets,
        recurringExpenses,
        transactions,
      });
      await queryClient.invalidateQueries();
      setBackupFeedback(
        `Restauración completada (${res.restoredAccounts} cuentas, ${res.restoredGoals} metas, ${res.restoredTransactions} movs nuevos).`,
      );
      showToast({
        type: "success",
        title: "Respaldo restaurado",
        message: `${res.restoredTransactions} movimientos importados.`,
      });
    } catch (err: any) {
      setBackupFeedback(
        err?.message || "El archivo seleccionado no es un respaldo válido.",
      );
      showToast({ type: "error", title: "Error al restaurar respaldo" });
    } finally {
      setBackupLoading(null);
    }
  }

  const sortedAccounts = useMemo(() => {
    const accountLastTxMap = transactions.reduce<Record<string, number>>(
      (acc, tx) => {
        const txTime = parseTime(tx.createdAt || tx.date);
        if (tx.accountId) {
          acc[tx.accountId] = Math.max(acc[tx.accountId] ?? 0, txTime);
        }
        if (tx.toAccountId) {
          acc[tx.toAccountId] = Math.max(acc[tx.toAccountId] ?? 0, txTime);
        }
        return acc;
      },
      {},
    );

    return [...accounts].sort((a, b) => {
      const lastUsedA = Math.max(
        parseTime(a.updatedAt),
        parseTime(a.createdAt),
        accountLastTxMap[a.id] ?? 0,
      );
      const lastUsedB = Math.max(
        parseTime(b.updatedAt),
        parseTime(b.createdAt),
        accountLastTxMap[b.id] ?? 0,
      );
      return lastUsedB - lastUsedA;
    });
  }, [accounts, transactions]);

  const sortedActiveGoals = useMemo(() => {
    const goalLastTxMap = transactions.reduce<Record<string, number>>(
      (acc, tx) => {
        if (tx.goalId) {
          const txTime = parseTime(tx.createdAt || tx.date);
          acc[tx.goalId] = Math.max(acc[tx.goalId] ?? 0, txTime);
        }
        return acc;
      },
      {},
    );

    return goals
      .filter((g) => g.status === "active")
      .sort((a, b) => {
        const lastUsedA = Math.max(
          parseTime(a.updatedAt),
          parseTime(a.createdAt),
          goalLastTxMap[a.id] ?? 0,
        );
        const lastUsedB = Math.max(
          parseTime(b.updatedAt),
          parseTime(b.createdAt),
          goalLastTxMap[b.id] ?? 0,
        );
        return lastUsedB - lastUsedA;
      });
  }, [goals, transactions]);

  const activeCurrencies = useMemo(() => {
    return Array.from(
      new Set([
        ...accounts.map((a) => a.currency || "ARS"),
        ...goals.map((g) => g.currency || "ARS"),
      ]),
    ) as Currency[];
  }, [accounts, goals]);

  const displayCurrencies = useMemo<Currency[]>(() => {
    return activeCurrencies.length > 0 ? activeCurrencies : ["ARS"];
  }, [activeCurrencies]);

  const primaryCurrency: Currency =
    selectedCurrency && displayCurrencies.includes(selectedCurrency)
      ? selectedCurrency
      : displayCurrencies[0];

  const metricsByCurrency = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeCurrencyMetrics>> = {};
    for (const curr of displayCurrencies) {
      map[curr] = computeCurrencyMetrics(
        curr,
        accounts,
        goals,
        recurringExpenses,
      );
    }
    return map;
  }, [displayCurrencies, accounts, goals, recurringExpenses]);

  const primaryMetrics = useMemo(
    () =>
      metricsByCurrency[primaryCurrency] ??
      computeCurrencyMetrics(primaryCurrency, accounts, goals, recurringExpenses),
    [metricsByCurrency, primaryCurrency, accounts, goals, recurringExpenses],
  );

  // Flujo del mes actual vs mes anterior + evolución del balance (últimos 14 días)
  const { monthlyFlow, balanceTrend } = useMemo(() => {
    const now = new Date();
    const curY = now.getFullYear();
    const curM = now.getMonth();
    const prevDate = new Date(curY, curM - 1, 1);
    const prevY = prevDate.getFullYear();
    const prevM = prevDate.getMonth();

    let curIncome = 0;
    let curExpense = 0;
    let prevIncome = 0;
    let prevExpense = 0;

    const currTxs = transactions.filter(
      (tx) =>
        (tx.currency || "ARS") === primaryCurrency &&
        tx.categoryId !== "cat-balance-adjustment" &&
        tx.type !== "transfer",
    );

    for (const tx of currTxs) {
      const dStr = (tx.date || tx.createdAt || "").slice(0, 10);
      if (!dStr) continue;
      const [yStr, mStr] = dStr.split("-");
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10) - 1;
      if (y === curY && m === curM) {
        if (tx.type === "income") curIncome += tx.amount;
        else if (tx.type === "expense") curExpense += tx.amount;
      } else if (y === prevY && m === prevM) {
        if (tx.type === "income") prevIncome += tx.amount;
        else if (tx.type === "expense") prevExpense += tx.amount;
      }
    }

    const incomePct =
      prevIncome > 0
        ? Math.round(((curIncome - prevIncome) / prevIncome) * 100)
        : null;
    const expensePct =
      prevExpense > 0
        ? Math.round(((curExpense - prevExpense) / prevExpense) * 100)
        : null;

    // Construir serie de 7 puntos de evolución de patrimonio hacia atrás desde hoy
    const points: SparklinePoint[] = [];
    const currentNet = primaryMetrics.netWorth;
    const deltasByDay: Record<string, number> = {};

    for (const tx of currTxs) {
      const dStr = (tx.date || tx.createdAt || "").slice(0, 10);
      if (!dStr) continue;
      const delta = tx.type === "income" ? tx.amount : -tx.amount;
      deltasByDay[dStr] = (deltasByDay[dStr] ?? 0) + delta;
    }

    let running = currentNet;
    const reversed: SparklinePoint[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(curY, curM, now.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const label = i === 0 ? "Hoy" : `${d.getDate()}/${d.getMonth() + 1}`;
      reversed.push({ label, value: running });
      running -= deltasByDay[iso] ?? 0;
    }
    points.push(...reversed.reverse());

    return {
      monthlyFlow: {
        income: curIncome,
        expense: curExpense,
        net: curIncome - curExpense,
        incomePct,
        expensePct,
      },
      balanceTrend: points,
    };
  }, [transactions, primaryCurrency, primaryMetrics.netWorth]);

  const recentTransactions = useMemo(
    () => transactions.slice(0, 4),
    [transactions],
  );

  const activeRecurring = useMemo(
    () => recurringExpenses.filter((r) => r.isActive),
    [recurringExpenses],
  );

  const handleOpenSetBudget = (catId?: string, currentAmount?: number) => {
    hapticSelection();
    const defaultCat = catId || expenseCategories[0]?.id || "";
    setBudgetCatId(defaultCat);
    setBudgetAmountStr(currentAmount ? numberToMoneyInput(currentAmount) : "");
    setShowBudgetModal(true);
  };

  const handleSaveBudget = () => {
    if (!budgetCatId) return;
    const parsed = parseMoneyInput(budgetAmountStr);
    if (isNaN(parsed) || parsed <= 0) return;

    setBudgetMutation.mutate(
      {
        categoryId: budgetCatId,
        currency: primaryCurrency,
        amount: parsed,
      },
      {
        onSuccess: () => {
          setShowBudgetModal(false);
          showToast({
            type: "success",
            title: "Presupuesto guardado",
            message: "Te avisaremos al alcanzar el 80% y 100%.",
          });
        },
        onError: () => {
          showToast({ type: "error", title: "No se pudo guardar el presupuesto" });
        },
      },
    );
  };

  // Cuotas futuras en moneda principal (prioriza planes activos cargados para estar 100% sincronizado)
  const futureInstallmentsAmount = useMemo(() => {
    const currAccountIds = new Set(
      accounts
        .filter((a) => (a.currency || "ARS") === primaryCurrency && a.type === "credit")
        .map((a) => a.id),
    );
    if (installments.length > 0 && currAccountIds.size > 0) {
      const fromPlans = installments
        .filter((i) => i.status === "active" && currAccountIds.has(i.accountId))
        .reduce((sum, i) => {
          const rem =
            i.remainingAmountCents != null
              ? Math.max(0, i.remainingAmountCents) / 100
              : Math.max(
                  0,
                  i.totalAmount -
                    i.installmentAmount * (i.paidInstallmentsCount ?? 0),
                );
          return sum + rem;
        }, 0);
      return Math.max(fromPlans, primaryMetrics.futureInstallmentsDebt);
    }
    return primaryMetrics.futureInstallmentsDebt;
  }, [accounts, installments, primaryCurrency, primaryMetrics.futureInstallmentsDebt]);

  const totalFundsBar = Math.max(
    primaryMetrics.available +
      primaryMetrics.reservedGoals +
      primaryMetrics.committed +
      futureInstallmentsAmount,
    1,
  );
  const availShare = Math.round((primaryMetrics.available / totalFundsBar) * 100);
  const reservedShare = Math.round((primaryMetrics.reservedGoals / totalFundsBar) * 100);
  const committedShare = Math.round((primaryMetrics.committed / totalFundsBar) * 100);
  const futureShare =
    futureInstallmentsAmount > 0
      ? Math.max(2, Math.round((futureInstallmentsAmount / totalFundsBar) * 100))
      : 0;
  const netWorthAfterInstallments =
    primaryMetrics.netWorth - futureInstallmentsAmount;

  const isInitialLoading = loadingAccounts && accounts.length === 0;

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
      {/* ── Top Bar minimalista ───────────────────────────────── */}
      <View className="flex-row items-center justify-between px-5 pt-3 pb-2.5">
        <View className="flex-row items-center gap-2.5 flex-1 mr-2">
          <PressableScale
            onPress={toggleSidebar}
            haptic="light"
            scaleTo={0.94}
            accessibilityLabel="Abrir menú lateral"
            className="w-10 h-10 rounded-[13px] bg-surface-800 border border-surface-600/80 items-center justify-center"
            style={{ borderCurve: "continuous" }}
          >
            <MaterialCommunityIcons
              name="menu"
              size={20}
              color={colors.text.primary}
            />
          </PressableScale>

          <Pressable
            onPress={() => {
              hapticSelection();
              if (auth.currentUser) setShowProfileModal(true);
              else toggleSidebar();
            }}
            className="flex-row items-center gap-2.5 flex-1 min-w-0 active:opacity-75"
            accessibilityLabel="Ver perfil de usuario"
          >
            {auth.currentUser?.photoURL ? (
              <Image
                source={{ uri: auth.currentUser.photoURL }}
                className="w-9 h-9 rounded-full"
              />
            ) : (
              <View className="w-9 h-9 rounded-full bg-primary-600/12 items-center justify-center">
                <Typography className="text-xs font-bold text-primary-600">
                  {(auth.currentUser?.displayName || auth.currentUser?.email || "U")
                    .slice(0, 2)
                    .toUpperCase()}
                </Typography>
              </View>
            )}
            <View className="flex-1 min-w-0">
              <Typography variant="caption" muted className="text-[11px]">
                Bienvenido
              </Typography>
              <Typography
                variant="h3"
                numberOfLines={1}
                className="text-[14px]"
              >
                {auth.currentUser?.displayName ||
                  auth.currentUser?.email?.split("@")[0] ||
                  "UNPO Finanzas"}
              </Typography>
            </View>
          </Pressable>
        </View>

        <View className="flex-row items-center gap-1.5">
          <PressableScale
            onPress={togglePrivacyMode}
            haptic="selection"
            scaleTo={0.92}
            accessibilityLabel="Alternar modo privacidad"
            className="w-9 h-9 rounded-full bg-surface-800 border border-surface-600/80 items-center justify-center"
          >
            <MaterialCommunityIcons
              name={privacyMode ? "eye-off-outline" : "eye-outline"}
              size={18}
              color={privacyMode ? colors.primary[600] : colors.text.secondary}
            />
          </PressableScale>
          <PressableScale
            onPress={() => setPersonalizationOpen(true)}
            haptic="selection"
            scaleTo={0.92}
            accessibilityLabel="Personalizar temas y pestañas"
            className="w-9 h-9 rounded-full bg-surface-800 border border-surface-600/80 items-center justify-center"
          >
            <MaterialCommunityIcons
              name="palette-swatch-outline"
              size={17}
              color={colors.primary[600]}
            />
          </PressableScale>
          <PressableScale
            onPress={() => setShowInfoModal(true)}
            haptic="selection"
            scaleTo={0.92}
            accessibilityLabel="Información de la app y respaldos"
            className="w-9 h-9 rounded-full bg-surface-800 border border-surface-600/80 items-center justify-center"
          >
            <MaterialCommunityIcons
              name="cog-outline"
              size={18}
              color={colors.text.secondary}
            />
          </PressableScale>
        </View>
      </View>

      {isInitialLoading ? (
        <DashboardSkeleton />
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerClassName="px-5 pt-2 pb-10 gap-5"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary[500]}
            />
          }
        >
          {/* ── 1. Hero Card: Patrimonio Neto & Acciones Rápidas ── */}
          <Card variant="hero" padding="lg" className="gap-4">
            {/* Selector de moneda si hay múltiples */}
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2">
                <Typography variant="label" muted>
                  Patrimonio neto
                </Typography>
                {displayCurrencies.length === 1 && (
                  <Badge size="xs" variant="neutral" label={primaryCurrency} />
                )}
              </View>

              {displayCurrencies.length > 1 ? (
                <View className="flex-row items-center gap-1 bg-surface-700/80 p-0.5 rounded-full">
                  {displayCurrencies.map((curr) => {
                    const active = curr === primaryCurrency;
                    return (
                      <Pressable
                        key={curr}
                        onPress={() => {
                          hapticSelection();
                          setSelectedCurrency(curr);
                        }}
                        className={`px-2.5 py-1 rounded-full ${
                          active ? "bg-surface-800" : ""
                        }`}
                      >
                        <Typography
                          className={`text-[11px] ${
                            active
                              ? "font-bold text-primary-600"
                              : "font-medium text-text-muted"
                          }`}
                        >
                          {curr}
                        </Typography>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <Pressable
                  onPress={() => router.navigate("/networth" as any)}
                  className="flex-row items-center gap-1 active:opacity-70"
                >
                  <Typography className="text-[11px] font-semibold text-primary-600">
                    Detalle
                  </Typography>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={14}
                    color={colors.primary[600]}
                  />
                </Pressable>
              )}
            </View>

            {/* Cifra principal */}
            <View className="gap-1.5">
              <Typography
                variant="display"
                numberOfLines={1}
                adjustsFontSizeToFit
                className={
                  primaryMetrics.netWorth >= 0
                    ? "text-text-primary"
                    : "text-danger-500"
                }
              >
                {formatAmount(primaryMetrics.netWorth, primaryCurrency)}
              </Typography>

              <View className="flex-row flex-wrap items-center gap-2">
                <Badge
                  size="sm"
                  variant="success"
                  dot
                  label={`Disponible ${formatAmount(primaryMetrics.available, primaryCurrency)}`}
                />
                {primaryMetrics.immediateDebt > 0 && (
                  <Badge
                    size="sm"
                    variant="warning"
                    label={`Deuda ${formatAmount(primaryMetrics.immediateDebt, primaryCurrency)}`}
                  />
                )}
              </View>
            </View>

            {/* Acciones rápidas estilo Revolut */}
            <View className="flex-row items-center justify-between pt-2 border-t border-surface-600/60 gap-2">
              {[
                {
                  label: "Gasto",
                  icon: "arrow-top-right" as IconName,
                  color: colors.danger[500],
                  bg: `${colors.danger[500]}16`,
                  onPress: () =>
                    router.push({
                      pathname: "/transaction/new",
                      params: { type: "expense" },
                    }),
                },
                {
                  label: "Ingreso",
                  icon: "arrow-bottom-left" as IconName,
                  color: colors.success[500],
                  bg: `${colors.success[500]}16`,
                  onPress: () =>
                    router.push({
                      pathname: "/transaction/new",
                      params: { type: "income" },
                    }),
                },
                {
                  label: "Transferir",
                  icon: "swap-horizontal" as IconName,
                  color: colors.info[500],
                  bg: `${colors.info[500]}16`,
                  onPress: () =>
                    router.push({
                      pathname: "/transaction/new",
                      params: { type: "transfer" },
                    }),
                },
                {
                  label: "Nueva cta",
                  icon: "credit-card-plus-outline" as IconName,
                  color: colors.primary[600],
                  bg: `${colors.primary[600]}16`,
                  onPress: () => router.push("/accounts/new"),
                },
              ].map((action) => (
                <PressableScale
                  key={action.label}
                  onPress={action.onPress}
                  haptic="light"
                  scaleTo={0.94}
                  className="flex-1 items-center gap-1.5 py-1.5"
                >
                  <View
                    className="w-11 h-11 rounded-[15px] items-center justify-center"
                    style={{
                      backgroundColor: action.bg,
                      borderCurve: "continuous",
                    }}
                  >
                    <MaterialCommunityIcons
                      name={action.icon}
                      size={20}
                      color={action.color}
                    />
                  </View>
                  <Typography className="text-[11px] font-semibold text-text-secondary">
                    {action.label}
                  </Typography>
                </PressableScale>
              ))}
            </View>
          </Card>

          {/* ── 2. Resumen de Flujo Mensual + Evolución ────────── */}
          <Card padding="md" className="gap-3.5">
            <View className="flex-row items-center justify-between">
              <View>
                <Typography variant="label" muted>
                  Flujo del mes ({primaryCurrency})
                </Typography>
                <Typography
                  variant="h2"
                  tabular
                  className={`mt-0.5 ${
                    monthlyFlow.net >= 0
                      ? "text-success-600"
                      : "text-danger-500"
                  }`}
                >
                  {monthlyFlow.net >= 0 ? "+" : ""}
                  {formatAmount(monthlyFlow.net, primaryCurrency)}
                </Typography>
              </View>
              <PressableScale
                onPress={() => router.navigate("/reports" as any)}
                haptic="selection"
                scaleTo={0.95}
                className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-full bg-surface-700/80"
              >
                <MaterialCommunityIcons
                  name="chart-areaspline"
                  size={14}
                  color={colors.primary[600]}
                />
                <Typography className="text-[11px] font-semibold text-primary-600">
                  Reportes
                </Typography>
              </PressableScale>
            </View>

            {/* Ingresos vs Gastos del mes */}
            <View className="flex-row gap-2.5">
              <View
                className="flex-1 bg-surface-700/60 p-3 rounded-[14px] gap-1"
                style={{ borderCurve: "continuous" }}
              >
                <View className="flex-row items-center justify-between">
                  <Typography variant="caption" muted className="text-[11px]">
                    Ingresos
                  </Typography>
                  {monthlyFlow.incomePct !== null && (
                    <Typography
                      className={`text-[10px] font-bold ${
                        monthlyFlow.incomePct >= 0
                          ? "text-success-600"
                          : "text-danger-500"
                      }`}
                    >
                      {monthlyFlow.incomePct >= 0 ? "+" : ""}
                      {monthlyFlow.incomePct}%
                    </Typography>
                  )}
                </View>
                <Typography
                  variant="numeric"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  className="text-[15px] text-success-600"
                >
                  {formatAmount(monthlyFlow.income, primaryCurrency)}
                </Typography>
              </View>

              <View
                className="flex-1 bg-surface-700/60 p-3 rounded-[14px] gap-1"
                style={{ borderCurve: "continuous" }}
              >
                <View className="flex-row items-center justify-between">
                  <Typography variant="caption" muted className="text-[11px]">
                    Gastos
                  </Typography>
                  {monthlyFlow.expensePct !== null && (
                    <Typography
                      className={`text-[10px] font-bold ${
                        monthlyFlow.expensePct <= 0
                          ? "text-success-600"
                          : "text-danger-500"
                      }`}
                    >
                      {monthlyFlow.expensePct >= 0 ? "+" : ""}
                      {monthlyFlow.expensePct}%
                    </Typography>
                  )}
                </View>
                <Typography
                  variant="numeric"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  className="text-[15px] text-danger-500"
                >
                  {formatAmount(monthlyFlow.expense, primaryCurrency)}
                </Typography>
              </View>
            </View>

            {/* Mini gráfico de evolución del balance (7 días) */}
            {balanceTrend.length > 1 && (
              <View className="pt-1">
                <SparklineChart
                  data={balanceTrend}
                  height={76}
                  color={
                    monthlyFlow.net >= 0
                      ? colors.success[500]
                      : colors.primary[500]
                  }
                  currency={primaryCurrency}
                  privacyMode={privacyMode}
                  compact
                />
                <View className="flex-row justify-between px-1 mt-0.5">
                  <Typography variant="caption" muted className="text-[10px]">
                    {balanceTrend[0]?.label}
                  </Typography>
                  <Typography variant="caption" muted className="text-[10px]">
                    Evolución 7 días
                  </Typography>
                  <Typography variant="caption" muted className="text-[10px]">
                    Hoy
                  </Typography>
                </View>
              </View>
            )}
          </Card>

          {/* ── 3. Distribución de Fondos (4 vías con Cuotas Futuras) ── */}
          {dashboardSections.fundsDistribution && (
            <Card padding="md" className="gap-3.5">
              <View className="flex-row items-center justify-between">
                <Typography variant="label" muted>
                  Distribución de fondos ({primaryCurrency})
                </Typography>
                <Typography variant="caption" muted className="text-[11px]">
                  Patrimonio y cuotas
                </Typography>
              </View>

              {/* Barra proporcional segmentada */}
              <View className="h-2.5 flex-row rounded-full overflow-hidden bg-surface-700 gap-0.5">
                {availShare > 0 && (
                  <View
                    style={{
                      flex: availShare,
                      backgroundColor: colors.success[500],
                    }}
                  />
                )}
                {reservedShare > 0 && (
                  <View
                    style={{
                      flex: reservedShare,
                      backgroundColor: colors.primary[500],
                    }}
                  />
                )}
                {committedShare > 0 && (
                  <View
                    style={{
                      flex: committedShare,
                      backgroundColor: colors.warning[500],
                    }}
                  />
                )}
                {futureShare > 0 && (
                  <View
                    style={{
                      flex: futureShare,
                      backgroundColor: colors.danger[500],
                    }}
                  />
                )}
              </View>

              {/* Grilla 2x2 para máxima legibilidad */}
              <View className="gap-2.5">
                <View className="flex-row gap-2.5">
                  <View
                    className="flex-1 bg-surface-700/55 px-3 py-2.5 rounded-[14px] gap-0.5"
                    style={{ borderCurve: "continuous" }}
                  >
                    <View className="flex-row items-center gap-1.5">
                      <View
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: colors.success[500] }}
                      />
                      <Typography variant="caption" muted className="text-[11px]">
                        Disponible
                      </Typography>
                    </View>
                    <Typography
                      variant="numeric"
                      className="text-[14px] text-success-600 mt-0.5"
                    >
                      {formatAmount(primaryMetrics.available, primaryCurrency)}
                    </Typography>
                  </View>

                  <View
                    className="flex-1 bg-surface-700/55 px-3 py-2.5 rounded-[14px] gap-0.5"
                    style={{ borderCurve: "continuous" }}
                  >
                    <View className="flex-row items-center gap-1.5">
                      <View
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: colors.primary[500] }}
                      />
                      <Typography variant="caption" muted className="text-[11px]">
                        Reservado
                      </Typography>
                    </View>
                    <Typography
                      variant="numeric"
                      className="text-[14px] text-primary-600 mt-0.5"
                    >
                      {formatAmount(primaryMetrics.reservedGoals, primaryCurrency)}
                    </Typography>
                  </View>
                </View>

                <View className="flex-row gap-2.5">
                  <View
                    className="flex-1 bg-surface-700/55 px-3 py-2.5 rounded-[14px] gap-0.5"
                    style={{ borderCurve: "continuous" }}
                  >
                    <View className="flex-row items-center gap-1.5">
                      <View
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: colors.warning[500] }}
                      />
                      <Typography variant="caption" muted className="text-[11px]">
                        Comprometido
                      </Typography>
                    </View>
                    <Typography
                      variant="numeric"
                      className="text-[14px] text-warning-600 mt-0.5"
                    >
                      {formatAmount(primaryMetrics.committed, primaryCurrency)}
                    </Typography>
                  </View>

                  <View
                    className="flex-1 bg-danger-500/10 border border-danger-500/20 px-3 py-2.5 rounded-[14px] gap-0.5"
                    style={{ borderCurve: "continuous" }}
                  >
                    <View className="flex-row items-center gap-1.5">
                      <View
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: colors.danger[500] }}
                      />
                      <Typography variant="caption" muted className="text-[11px]">
                        Cuotas futuras
                      </Typography>
                    </View>
                    <Typography
                      variant="numeric"
                      className="text-[14px] text-danger-500 mt-0.5"
                    >
                      {futureInstallmentsAmount > 0
                        ? `-${formatAmount(futureInstallmentsAmount, primaryCurrency)}`
                        : formatAmount(0, primaryCurrency)}
                    </Typography>
                  </View>
                </View>
              </View>

              {/* Patrimonio neto real descontando cuotas futuras */}
              {futureInstallmentsAmount > 0 && (
                <View className="flex-row items-center justify-between pt-2.5 border-t border-surface-600/60 gap-2">
                  <Typography variant="caption" muted className="text-[11px] flex-1">
                    Patrimonio neto tras cuotas futuras
                  </Typography>
                  <Typography
                    variant="numeric"
                    className={`text-[13px] ${
                      netWorthAfterInstallments >= 0
                        ? "text-text-primary"
                        : "text-danger-500"
                    }`}
                  >
                    {formatAmount(netWorthAfterInstallments, primaryCurrency)}
                  </Typography>
                </View>
              )}
            </Card>
          )}

          {/* ── 4. Últimos Movimientos ─────────────────────────── */}
          {recentTransactions.length > 0 && (
            <View className="gap-2.5">
              <SectionHeader
                title="Últimos movimientos"
                actionLabel="Ver todos"
                onAction={() => router.navigate("/activity" as any)}
              />
              <Card padding="none" className="overflow-hidden">
                {recentTransactions.map((tx, idx) => {
                  const cat = categoryMap[tx.categoryId];
                  const acc = accountMap[tx.accountId];
                  const isIncome = tx.type === "income";
                  const isTransfer = tx.type === "transfer";
                  const iconColor =
                    cat?.color ??
                    (isIncome
                      ? colors.success[500]
                      : isTransfer
                        ? colors.info[500]
                        : colors.primary[500]);

                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => {
                        hapticSelection();
                        router.navigate("/activity" as any);
                      }}
                      className={`flex-row items-center gap-3 px-4 py-3 active:bg-surface-700/60 ${
                        idx < recentTransactions.length - 1
                          ? "border-b border-surface-600/50"
                          : ""
                      }`}
                    >
                      <View
                        className="w-10 h-10 rounded-[12px] items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${iconColor}1A`,
                          borderCurve: "continuous",
                        }}
                      >
                        <MaterialCommunityIcons
                          name={
                            (cat?.icon as IconName) ||
                            (isTransfer
                              ? "swap-horizontal"
                              : isIncome
                                ? "arrow-bottom-left"
                                : "cart-outline")
                          }
                          size={19}
                          color={iconColor}
                        />
                      </View>

                      <View className="flex-1 min-w-0">
                        <Typography
                          variant="h3"
                          className="text-[14px]"
                          numberOfLines={1}
                        >
                          {tx.description || cat?.name || "Movimiento"}
                        </Typography>
                        <Typography
                          variant="caption"
                          muted
                          className="text-[11px] mt-0.5"
                          numberOfLines={1}
                        >
                          {acc?.name ?? "Cuenta"} ·{" "}
                          {formatRelativeDate(tx.date || tx.createdAt)}
                        </Typography>
                      </View>

                      <Typography
                        variant="numeric"
                        className={`text-[14px] ${
                          isIncome
                            ? "text-success-600"
                            : isTransfer
                              ? "text-info-600"
                              : "text-text-primary"
                        }`}
                      >
                        {isIncome ? "+" : isTransfer ? "" : "-"}
                        {formatAmount(tx.amount, tx.currency || "ARS")}
                      </Typography>
                    </Pressable>
                  );
                })}
              </Card>
            </View>
          )}

          {/* ── 5. Presupuestos del mes ────────────────────────── */}
          {dashboardSections.budgets && (
            <View className="gap-2.5">
              <SectionHeader
                title="Presupuestos del mes"
                actionLabel="+ Configurar"
                onAction={() => handleOpenSetBudget()}
              />

              {loadingBudgets ? (
                <ActivityIndicator color={colors.primary[500]} />
              ) : budgets.length === 0 ? (
                <PressableScale
                  onPress={() => handleOpenSetBudget()}
                  haptic="light"
                >
                  <Card
                    padding="md"
                    className="flex-row items-center justify-between gap-3"
                  >
                    <View className="flex-row items-center gap-3 flex-1">
                      <View
                        className="w-10 h-10 rounded-[13px] bg-primary-600/12 items-center justify-center"
                        style={{ borderCurve: "continuous" }}
                      >
                        <MaterialCommunityIcons
                          name="chart-arc"
                          size={20}
                          color={colors.primary[600]}
                        />
                      </View>
                      <View className="flex-1">
                        <Typography variant="h3" className="text-[14px]">
                          Fija límites por categoría
                        </Typography>
                        <Typography variant="caption" muted>
                          Alertas automáticas al 80% y 100%
                        </Typography>
                      </View>
                    </View>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={18}
                      color={colors.text.muted}
                    />
                  </Card>
                </PressableScale>
              ) : (
                <View className="gap-2.5">
                  {budgets.slice(0, 4).map((b) => {
                    const spent = b.spentAmount ?? 0;
                    const limitAmount = b.amount;
                    const pct =
                      b.percentage ??
                      (limitAmount > 0
                        ? Math.round((spent / limitAmount) * 100)
                        : 0);
                    const isDanger = pct >= 100;
                    const isWarning = pct >= 80 && pct < 100;
                    const barColor = isDanger
                      ? colors.danger[500]
                      : isWarning
                        ? colors.warning[500]
                        : colors.success[500];

                    return (
                      <PressableScale
                        key={b.id}
                        onPress={() => handleOpenSetBudget(b.categoryId, b.amount)}
                        haptic="selection"
                        scaleTo={0.98}
                      >
                        <Card padding="sm" className="gap-2.5">
                          <View className="flex-row items-center justify-between gap-2">
                            <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                              <View
                                className="w-8 h-8 rounded-[10px] items-center justify-center"
                                style={{
                                  backgroundColor: `${b.categoryColor || colors.primary[500]}1C`,
                                  borderCurve: "continuous",
                                }}
                              >
                                <MaterialCommunityIcons
                                  name={
                                    (b.categoryIcon as IconName) || "tag"
                                  }
                                  size={16}
                                  color={b.categoryColor || colors.primary[500]}
                                />
                              </View>
                              <Typography
                                variant="h3"
                                className="text-[14px] flex-1"
                                numberOfLines={1}
                              >
                                {b.categoryName || "Categoría"}
                              </Typography>
                            </View>

                            <Badge
                              size="xs"
                              variant={
                                isDanger
                                  ? "danger"
                                  : isWarning
                                    ? "warning"
                                    : "success"
                              }
                              label={`${pct}%`}
                            />
                          </View>

                          <AnimatedProgressBar
                            progress={Math.min(100, pct)}
                            color={barColor}
                            height={6}
                          />

                          <View className="flex-row justify-between">
                            <Typography variant="caption" muted className="text-[11px]">
                              Gastado {formatAmount(spent, b.currency)}
                            </Typography>
                            <Typography
                              variant="numeric"
                              className="text-[11px] text-text-secondary"
                            >
                              Límite {formatAmount(limitAmount, b.currency)}
                            </Typography>
                          </View>
                        </Card>
                      </PressableScale>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* ── 6. Cuentas ─────────────────────────────────────── */}
          {dashboardSections.accounts && (
            <View className="gap-2.5">
              <SectionHeader
                title="Cuentas"
                subtitle={`${sortedAccounts.length} activas`}
                actionLabel="Ver todas"
                onAction={() => router.navigate("/accounts" as any)}
              />

              {sortedAccounts.length === 0 ? (
                <Card padding="md" className="items-center gap-2">
                  <Typography variant="caption" muted>
                    Aún no tienes cuentas registradas.
                  </Typography>
                  <Button
                    title="Crear primera cuenta"
                    size="sm"
                    onPress={() => router.push("/accounts/new")}
                  />
                </Card>
              ) : (
                <View className="gap-2.5">
                  {sortedAccounts.slice(0, 4).map((account) => (
                    <AccountCard
                      key={account.id}
                      account={account}
                      onPress={() => router.push(`/accounts/${account.id}`)}
                    />
                  ))}
                </View>
              )}
            </View>
          )}

          {/* ── 7. Metas de ahorro ─────────────────────────────── */}
          {dashboardSections.goals && (
            <View className="gap-2.5">
              <SectionHeader
                title="Metas de ahorro"
                actionLabel="Ver todas"
                onAction={() => router.navigate("/goals" as any)}
              />

              {loadingGoals ? (
                <ActivityIndicator color={colors.primary[500]} />
              ) : sortedActiveGoals.length === 0 ? (
                <PressableScale
                  onPress={() => router.push("/goals/new")}
                  haptic="light"
                >
                  <Card
                    padding="md"
                    className="flex-row items-center justify-between gap-3"
                  >
                    <View className="flex-row items-center gap-3 flex-1">
                      <View
                        className="w-10 h-10 rounded-[13px] bg-primary-600/12 items-center justify-center"
                        style={{ borderCurve: "continuous" }}
                      >
                        <MaterialCommunityIcons
                          name="piggy-bank-outline"
                          size={20}
                          color={colors.primary[600]}
                        />
                      </View>
                      <View className="flex-1">
                        <Typography variant="h3" className="text-[14px]">
                          Crea tu primera meta
                        </Typography>
                        <Typography variant="caption" muted>
                          Reserva fondos para objetivos puntuales
                        </Typography>
                      </View>
                    </View>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={18}
                      color={colors.text.muted}
                    />
                  </Card>
                </PressableScale>
              ) : (
                <View className="gap-2.5">
                  {sortedActiveGoals.slice(0, 3).map((goal) => (
                    <GoalCard
                      key={goal.id}
                      goal={goal}
                      onPress={() => router.push(`/goals/${goal.id}`)}
                    />
                  ))}
                </View>
              )}
            </View>
          )}

          {/* ── 8. Próximos vencimientos / Automáticos ─────────── */}
          {dashboardSections.recurring && (
            <View className="gap-2.5">
              <SectionHeader
                title="Próximos vencimientos"
                actionLabel="Gestionar"
                onAction={() => router.push("/recurring")}
              />

              {loadingRecurring ? (
                <ActivityIndicator color={colors.primary[500]} />
              ) : activeRecurring.length === 0 ? (
                <PressableScale
                  onPress={() => router.push("/recurring")}
                  haptic="light"
                >
                  <Card
                    padding="md"
                    className="flex-row items-center justify-between gap-3"
                  >
                    <View className="flex-row items-center gap-3 flex-1">
                      <View
                        className="w-10 h-10 rounded-[13px] bg-primary-600/12 items-center justify-center"
                        style={{ borderCurve: "continuous" }}
                      >
                        <MaterialCommunityIcons
                          name="calendar-sync"
                          size={20}
                          color={colors.primary[600]}
                        />
                      </View>
                      <View className="flex-1">
                        <Typography variant="h3" className="text-[14px]">
                          Configura gastos e ingresos fijos
                        </Typography>
                        <Typography variant="caption" muted>
                          Automatiza suscripciones, alquileres y sueldos
                        </Typography>
                      </View>
                    </View>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={18}
                      color={colors.text.muted}
                    />
                  </Card>
                </PressableScale>
              ) : (
                <Card padding="none" className="overflow-hidden">
                  {activeRecurring.slice(0, 4).map((item, idx) => {
                    const linkedAcc = accounts.find(
                      (a) => a.id === item.accountId,
                    );
                    const accName =
                      linkedAcc?.name ?? item.accountName ?? "Cuenta";
                    const isIncome = (item.type ?? "expense") === "income";
                    const accentColor =
                      item.color ||
                      (isIncome ? colors.success[500] : colors.primary[500]);

                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => {
                          hapticSelection();
                          router.push({
                            pathname: "/recurring",
                            params: { itemId: item.id },
                          });
                        }}
                        className={`flex-row items-center gap-3 px-4 py-3 active:bg-surface-700/60 ${
                          idx < Math.min(activeRecurring.length, 4) - 1
                            ? "border-b border-surface-600/50"
                            : ""
                        }`}
                      >
                        <View
                          className="w-10 h-10 rounded-[12px] items-center justify-center shrink-0"
                          style={{
                            backgroundColor: `${accentColor}1C`,
                            borderCurve: "continuous",
                          }}
                        >
                          <MaterialCommunityIcons
                            name={
                              (item.icon as IconName) ||
                              (isIncome ? "cash-plus" : "calendar-sync")
                            }
                            size={19}
                            color={accentColor}
                          />
                        </View>
                        <View className="flex-1 min-w-0">
                          <Typography
                            variant="h3"
                            className="text-[14px]"
                            numberOfLines={1}
                          >
                            {item.name}
                          </Typography>
                          <Typography
                            variant="caption"
                            muted
                            className="text-[11px] mt-0.5"
                            numberOfLines={1}
                          >
                            {accName} · Día {item.dueDay}
                          </Typography>
                        </View>
                        <Typography
                          variant="numeric"
                          className={`text-[14px] ${
                            isIncome ? "text-success-600" : "text-danger-500"
                          }`}
                        >
                          {isIncome ? "+" : "-"}
                          {formatAmount(item.amount, item.currency)}
                        </Typography>
                      </Pressable>
                    );
                  })}
                </Card>
              )}
            </View>
          )}

          {/* ── Pie minimalista ────────────────────────────────── */}
          <Pressable
            onPress={() => setShowInfoModal(true)}
            className="mt-2 pt-4 border-t border-surface-600/50 flex-row items-center justify-center gap-1.5 active:opacity-70"
          >
            <MaterialCommunityIcons
              name="information-outline"
              size={14}
              color={colors.text.muted}
            />
            <Typography variant="caption" muted className="text-[11px]">
              {appName} v{appVersion} · Acerca de y respaldos
            </Typography>
          </Pressable>
        </ScrollView>
      )}

      {/* ── Modal: Perfil del Usuario ────────────────────────── */}
      <UserProfileModal
        visible={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        totalAccounts={accounts.length}
        totalTransactions={transactionsData?.total ?? transactions.length}
        totalGoals={goals.length}
        totalBudgets={budgets.length}
        totalRecurring={recurringExpenses.length}
      />

      {/* ── Sheet: Acerca de UNPO, Respaldos y Cuenta ─────────── */}
      <SheetModal
        visible={showInfoModal}
        onClose={() => setShowInfoModal(false)}
        title={appName}
        subtitle={`Versión ${appVersion}`}
      >
        {loadingStats && !systemStats ? (
          <View className="py-8 items-center justify-center gap-2">
            <ActivityIndicator color={colors.primary[600]} />
            <Typography variant="caption" muted>
              Consultando estado del servidor...
            </Typography>
          </View>
        ) : (
          <View className="gap-3 pb-2">
            <ThemeToggle />

            {/* Estado del servidor y D1 */}
            <Card variant="subtle" padding="sm" className="gap-2.5">
              <View className="flex-row items-center justify-between">
                <Typography variant="caption" muted>
                  Hora del servidor ({systemStats?.serverTimezone ?? "GMT-3"})
                </Typography>
                <Typography variant="numeric" className="text-xs">
                  {liveServerTime ?? systemStats?.serverTimeFormatted ?? "—"}
                </Typography>
              </View>
              <View className="flex-row items-center justify-between">
                <Typography variant="caption" muted>
                  Usuarios registrados
                </Typography>
                <Typography variant="numeric" className="text-xs text-primary-600">
                  {systemStats?.activeUsers ?? 1}
                </Typography>
              </View>
              <View className="gap-1.5 pt-1 border-t border-surface-600/50">
                <View className="flex-row items-center justify-between">
                  <Typography variant="caption" muted>
                    Almacenamiento en la nube
                  </Typography>
                  <Typography variant="numeric" className="text-xs">
                    {formatBytes(systemStats?.dbSizeBytes ?? 0)} /{" "}
                    {formatBytes(
                      systemStats?.dbQuotaBytes ?? 5 * 1024 * 1024 * 1024,
                    )}
                  </Typography>
                </View>
                <AnimatedProgressBar
                  progress={Math.max(
                    2,
                    ((systemStats?.dbSizeBytes ?? 0) /
                      (systemStats?.dbQuotaBytes ?? 5 * 1024 * 1024 * 1024)) *
                      100,
                  )}
                  color={colors.success[500]}
                  height={5}
                />
                <Typography variant="caption" muted className="text-[11px]">
                  {systemStats?.totalAccounts ?? accounts.length} cuentas ·{" "}
                  {systemStats?.totalTransactions ?? 0} movs ·{" "}
                  {systemStats?.totalGoals ?? goals.length} metas
                </Typography>
              </View>
            </Card>

            {/* Respaldo y exportación */}
            <Card variant="subtle" padding="sm" className="gap-2.5">
              <Typography variant="label" muted>
                Respaldo y exportación
              </Typography>
              <View className="flex-row gap-2">
                <Button
                  title={backupLoading === "csv" ? "Exportando..." : "CSV Excel"}
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={backupLoading !== null}
                  onPress={handleExportCsv}
                />
                <Button
                  title={backupLoading === "json" ? "Generando..." : "Backup JSON"}
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={backupLoading !== null}
                  onPress={handleExportJson}
                />
              </View>
              <Button
                title={
                  backupLoading === "restore"
                    ? "Restaurando..."
                    : "Importar copia JSON"
                }
                variant="soft"
                size="sm"
                disabled={backupLoading !== null}
                onPress={handleImportJson}
              />
              {backupFeedback && (
                <Typography
                  variant="caption"
                  className="text-center text-[11px] text-primary-600 font-medium"
                >
                  {backupFeedback}
                </Typography>
              )}
            </Card>

            {/* Panel de errores (solo visible para administrador) */}
            {isAdmin && (
              <Button
                title="Abrir panel de errores"
                variant="soft"
                size="sm"
                icon={
                  <MaterialCommunityIcons
                    name="bug-check-outline"
                    size={16}
                    color={colors.primary[600]}
                  />
                }
                onPress={() => {
                  setShowInfoModal(false);
                  router.push("/admin/errors");
                }}
              />
            )}

            {/* OTA y Cerrar sesión */}
            <View className="flex-row gap-2 pt-1">
              <Button
                title={checkingUpdate ? "Verificando..." : "Buscar actualización"}
                variant="secondary"
                size="sm"
                className="flex-1"
                loading={checkingUpdate}
                onPress={handleCheckUpdate}
              />
              {auth.currentUser && (
                <Button
                  title="Salir"
                  variant="danger"
                  size="sm"
                  onPress={() => {
                    setShowInfoModal(false);
                    signOut(auth);
                  }}
                />
              )}
            </View>
            {updateMessage && (
              <Typography
                variant="caption"
                muted
                className="text-center text-[11px]"
              >
                {updateMessage}
              </Typography>
            )}
          </View>
        )}
      </SheetModal>

      {/* ── Sheet: Configurar Presupuesto por Categoría ──────── */}
      <SheetModal
        visible={showBudgetModal}
        onClose={() => setShowBudgetModal(false)}
        title="Presupuesto mensual"
        subtitle={`Establece un límite en ${primaryCurrency}`}
      >
        <View className="gap-4 pb-2">
          <View className="gap-1.5">
            <Typography variant="label" muted>
              Categoría
            </Typography>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2 py-1"
            >
              {expenseCategories.map((cat) => {
                const isSel = budgetCatId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => {
                      hapticSelection();
                      setBudgetCatId(cat.id);
                      const existing = budgets.find(
                        (b) => b.categoryId === cat.id,
                      );
                      if (existing) {
                        setBudgetAmountStr(numberToMoneyInput(existing.amount));
                      }
                    }}
                    className={`flex-row items-center px-3 py-2 rounded-[12px] gap-2 border ${
                      isSel
                        ? "bg-primary-600 border-primary-600"
                        : "bg-surface-700/70 border-surface-600/50"
                    }`}
                    style={{ borderCurve: "continuous" }}
                  >
                    <MaterialCommunityIcons
                      name={(cat.icon as IconName) || "tag"}
                      size={14}
                      color={isSel ? colors.white : cat.color}
                    />
                    <Typography
                      className={`text-xs ${
                        isSel
                          ? "font-semibold text-white"
                          : "text-text-primary font-medium"
                      }`}
                    >
                      {cat.name}
                    </Typography>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View className="gap-1.5">
            <Typography variant="label" muted>
              Monto límite ({primaryCurrency})
            </Typography>
            <TextInput
              value={budgetAmountStr}
              onChangeText={(txt) => setBudgetAmountStr(formatMoneyInput(txt))}
              placeholder="0,00"
              placeholderTextColor={colors.text.muted}
              keyboardType="decimal-pad"
              className="bg-surface-700/80 border border-surface-600/60 px-4 py-3.5 rounded-[14px] text-text-primary text-2xl font-bold"
              style={{ fontFamily: "Inter_700Bold" }}
            />
          </View>

          <View className="gap-2 pt-1">
            <Button
              title={
                budgets.some((b) => b.categoryId === budgetCatId)
                  ? "Actualizar presupuesto"
                  : "Guardar presupuesto"
              }
              onPress={handleSaveBudget}
              loading={setBudgetMutation.isPending}
              disabled={
                !budgetCatId ||
                !budgetAmountStr ||
                isNaN(parseMoneyInput(budgetAmountStr)) ||
                parseMoneyInput(budgetAmountStr) <= 0
              }
            />

            {Boolean(budgets.find((b) => b.categoryId === budgetCatId)) && (
              <Button
                title="Eliminar presupuesto"
                variant="danger"
                onPress={() => {
                  const existing = budgets.find(
                    (b) => b.categoryId === budgetCatId,
                  );
                  if (existing) {
                    deleteBudgetMutation.mutate(existing.id, {
                      onSuccess: () => {
                        setShowBudgetModal(false);
                        showToast({
                          type: "info",
                          title: "Presupuesto eliminado",
                        });
                      },
                    });
                  }
                }}
                loading={deleteBudgetMutation.isPending}
              />
            )}
          </View>
        </View>
      </SheetModal>
    </SafeAreaView>
  );
}
