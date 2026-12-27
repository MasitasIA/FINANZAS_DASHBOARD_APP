import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  Button,
  Card,
  ConfirmModal,
  Typography,
} from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";
import {
  useCreateTransaction,
  useDeleteTransaction,
  useTransactions,
  useUpdateTransaction,
} from "@/hooks/useTransactions";
import { useAccounts } from "@/hooks/useAccounts";
import { useCategories } from "@/hooks/useCategories";
import { useGoals } from "@/hooks/useGoals";
import {
  formatCurrency,
  formatDate,
  formatMoneyInput,
  formatRelativeDate,
  numberToMoneyInput,
  parseMoneyInput,
} from "@/utils/formatters";
import type { Currency, Transaction } from "@/types";

type ActivityFilter = "all" | "expense" | "income" | "goals" | "transfer";

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/** Determina si una transacción corresponde a un ahorro/aporte o retiro de una Meta de Ahorro */
function isGoalSavingsTx(tx: Transaction): boolean {
  return (
    Boolean(tx.goalId) ||
    tx.categoryId === "cat-savings" ||
    tx.accountId === "direct-goal"
  );
}

/** Determina si dentro de una meta es un retiro (true) o un aporte a la meta (false) */
function isGoalWithdrawalTx(tx: Transaction): boolean {
  return tx.type === "income" && tx.categoryId === "cat-savings";
}

export default function LatestActivityScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const toggleSidebar = useThemeStore((s) => s.toggleSidebar);
  const privacyMode = useThemeStore((s) => s.privacyMode);

  const now = useMemo(() => new Date(), []);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth()); // 0-11

  const [pageSize, setPageSize] = useState(200);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Estado para detalle / edición / eliminación de movimiento
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editDesc, setEditDesc] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editAmountStr, setEditAmountStr] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Rango de fechas del mes seleccionado (YYYY-MM-01 a YYYY-MM-últimoDía)
  const { startDate, endDate } = useMemo(() => {
    const mm = String(selectedMonth + 1).padStart(2, "0");
    const lastDay = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    return {
      startDate: `${selectedYear}-${mm}-01`,
      endDate: `${selectedYear}-${mm}-${String(lastDay).padStart(2, "0")}`,
    };
  }, [selectedYear, selectedMonth]);

  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const isCurrentMonth =
    selectedYear === now.getFullYear() && selectedMonth === now.getMonth();

  const {
    data: transactionsData,
    isLoading,
    isRefetching,
    refetch,
  } = useTransactions({
    pageSize,
    startDate,
    endDate,
    accountId: accountFilter === "all" ? undefined : accountFilter,
  });

  const { data: accountsData } = useAccounts();
  const { data: categoriesData } = useCategories();
  const { data: goalsData } = useGoals();
  const createTxMutation = useCreateTransaction();
  const updateTxMutation = useUpdateTransaction();
  const deleteTxMutation = useDeleteTransaction();

  const accounts = useMemo(
    () => accountsData?.data ?? [],
    [accountsData?.data],
  );
  const categories = useMemo(
    () => categoriesData?.data ?? [],
    [categoriesData?.data],
  );
  const goals = useMemo(() => goalsData?.data ?? [], [goalsData?.data]);
  const rawTransactions = useMemo(
    () => transactionsData?.data ?? [],
    [transactionsData?.data],
  );

  const accountMap = useMemo(() => {
    const map: Record<string, { name: string; color: string }> = {};
    accounts.forEach((a) => {
      map[a.id] = { name: a.name, color: a.color };
    });
    return map;
  }, [accounts]);

  const categoryMap = useMemo(() => {
    const map: Record<
      string,
      { name: string; icon: string; color: string }
    > = {
      "cat-balance-adjustment": {
        name: "Ajuste de Saldo",
        icon: "scale-balance",
        color: "#64748b",
      },
    };
    categories.forEach((c) => {
      map[c.id] = { name: c.name, icon: c.icon, color: c.color };
    });
    return map;
  }, [categories]);

  const goalMap = useMemo(() => {
    const map: Record<
      string,
      { name: string; icon: string; color: string }
    > = {};
    goals.forEach((g) => {
      map[g.id] = { name: g.name, icon: g.icon, color: g.color };
    });
    return map;
  }, [goals]);

  const formatAmount = (amount: number, curr: Currency = "ARS") =>
    privacyMode ? `${curr} ••••••` : formatCurrency(amount, curr);

  // Filtrado por búsqueda de texto y mes seleccionado
  const monthSearchedTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rawTransactions.filter((tx) => {
      const txDate = (tx.date || tx.createdAt || "").slice(0, 10);
      if (txDate && (txDate < startDate || txDate > endDate)) {
        return false;
      }
      if (!q) return true;

      const accName = accountMap[tx.accountId]?.name?.toLowerCase() ?? "";
      const catName = categoryMap[tx.categoryId]?.name?.toLowerCase() ?? "";
      const goalName = tx.goalId
        ? (goalMap[tx.goalId]?.name?.toLowerCase() ?? "")
        : "";
      const desc = tx.description?.toLowerCase() ?? "";
      const note = tx.note?.toLowerCase() ?? "";
      const author = tx.authorName?.toLowerCase() ?? "";
      return (
        desc.includes(q) ||
        note.includes(q) ||
        accName.includes(q) ||
        catName.includes(q) ||
        goalName.includes(q) ||
        author.includes(q)
      );
    });
  }, [
    rawTransactions,
    searchQuery,
    startDate,
    endDate,
    accountMap,
    categoryMap,
    goalMap,
  ]);

  // Separar Ahorros en Metas de los Movimientos Regulares (Ingresos, Gastos y Transferencias)
  const goalTransactions = useMemo(
    () => monthSearchedTransactions.filter((tx) => isGoalSavingsTx(tx)),
    [monthSearchedTransactions],
  );

  const regularTransactions = useMemo(() => {
    const nonGoal = monthSearchedTransactions.filter(
      (tx) => !isGoalSavingsTx(tx),
    );
    if (activityFilter === "all") return nonGoal;
    if (activityFilter === "goals") return [];
    return nonGoal.filter((tx) => tx.type === activityFilter);
  }, [monthSearchedTransactions, activityFilter]);

  const visibleGoalTransactions = useMemo(() => {
    if (activityFilter === "all" || activityFilter === "goals") {
      return goalTransactions;
    }
    return [];
  }, [goalTransactions, activityFilter]);

  // Agrupar movimientos regulares por fecha (YYYY-MM-DD)
  const groupedRegularByDate = useMemo(() => {
    const groups: { dateKey: string; label: string; items: Transaction[] }[] =
      [];
    const map = new Map<string, Transaction[]>();

    regularTransactions.forEach((tx) => {
      const dateKey = (tx.date || tx.createdAt || "").slice(0, 10);
      const list = map.get(dateKey);
      if (list) {
        list.push(tx);
      } else {
        map.set(dateKey, [tx]);
      }
    });

    map.forEach((items, dateKey) => {
      groups.push({
        dateKey,
        label: dateKey ? formatRelativeDate(dateKey) : "Recientes",
        items,
      });
    });

    return groups;
  }, [regularTransactions]);

  // Resumen del mes separando: Ingresos, Gastos reales (sin metas) y Ahorros en Metas
  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let goalSavings = 0;
    const primaryCurr: Currency =
      monthSearchedTransactions[0]?.currency ??
      accounts[0]?.currency ??
      "ARS";

    monthSearchedTransactions.forEach((tx) => {
      if (tx.currency !== primaryCurr) return;
      if (isGoalSavingsTx(tx)) {
        if (isGoalWithdrawalTx(tx)) {
          goalSavings -= tx.amount;
        } else {
          goalSavings += tx.amount;
        }
        return;
      }
      if (tx.type === "income") income += tx.amount;
      if (tx.type === "expense") expense += tx.amount;
    });

    return {
      income,
      expense,
      goalSavings: Math.max(0, goalSavings),
      currency: primaryCurr,
    };
  }, [monthSearchedTransactions, accounts]);

  const handleOpenTxModal = (tx: Transaction) => {
    setSelectedTx(tx);
    setIsEditing(false);
    setEditDesc(tx.description);
    setEditNote(tx.note ?? "");
    setEditAmountStr(numberToMoneyInput(tx.amount));
  };

  const handleSaveEdit = () => {
    if (!selectedTx) return;
    const parsed = parseMoneyInput(editAmountStr);
    if (isNaN(parsed) || parsed <= 0) return;

    updateTxMutation.mutate(
      {
        id: selectedTx.id,
        data: {
          description: editDesc.trim() || selectedTx.description,
          note: editNote.trim() || undefined,
          amount: parsed,
        },
      },
      {
        onSuccess: () => {
          setIsEditing(false);
          setSelectedTx(null);
        },
      },
    );
  };

  const handleConfirmDelete = () => {
    if (!selectedTx) return;
    deleteTxMutation.mutate(selectedTx.id, {
      onSuccess: () => {
        setShowDeleteConfirm(false);
        setSelectedTx(null);
      },
    });
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 pb-10"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.primary[500]}
          />
        }
      >
        {/* ── Header ─────────────────────────────────────────── */}
        <View className="flex-row items-center justify-between pt-6 pb-3">
          <View className="flex-row items-center gap-3 flex-1 mr-2">
            <Pressable
              onPress={toggleSidebar}
              className="w-10 h-10 rounded-2xl bg-surface-800 border border-surface-600/80 items-center justify-center shrink-0 active:opacity-80"
              accessibilityLabel="Abrir menú lateral"
            >
              <MaterialCommunityIcons
                name="menu"
                size={22}
                color={colors.text.primary}
              />
            </Pressable>
            <View className="flex-1">
              <Typography variant="h1" className="text-2xl">
                Última Actividad
              </Typography>
              <Typography variant="caption" muted className="text-xs">
                {monthSearchedTransactions.length}{" "}
                {monthSearchedTransactions.length === 1
                  ? "movimiento en el mes"
                  : "movimientos en el mes"}
              </Typography>
            </View>
          </View>

          <Button
            title="+ Nuevo"
            size="sm"
            onPress={() => router.push("/transaction/new")}
          />
        </View>

        {/* ── Selector de Mes y Año ──────────────────────────── */}
        <View className="flex-row items-center justify-between bg-surface-800 border border-surface-600/80 rounded-2xl p-2 mb-3">
          <Pressable
            onPress={handlePrevMonth}
            className="w-9 h-9 rounded-xl bg-surface-700 items-center justify-center active:opacity-75"
            accessibilityLabel="Mes anterior"
          >
            <MaterialCommunityIcons
              name="chevron-left"
              size={22}
              color={colors.text.primary}
            />
          </Pressable>

          <View className="items-center flex-1 px-2">
            <Typography className="text-sm font-bold text-text-primary">
              {MONTH_NAMES[selectedMonth]} {selectedYear}
            </Typography>
            {!isCurrentMonth && (
              <Pressable
                onPress={() => {
                  setSelectedYear(now.getFullYear());
                  setSelectedMonth(now.getMonth());
                }}
              >
                <Typography className="text-[11px] font-semibold text-primary-600">
                  Volver a este mes
                </Typography>
              </Pressable>
            )}
          </View>

          <Pressable
            onPress={handleNextMonth}
            className="w-9 h-9 rounded-xl bg-surface-700 items-center justify-center active:opacity-75"
            accessibilityLabel="Mes siguiente"
          >
            <MaterialCommunityIcons
              name="chevron-right"
              size={22}
              color={colors.text.primary}
            />
          </Pressable>
        </View>

        {/* ── Buscador de Movimientos ────────────────────────── */}
        <View className="flex-row items-center bg-surface-800 border border-surface-600/80 rounded-2xl px-3.5 py-2 mb-3 gap-2">
          <MaterialCommunityIcons
            name="magnify"
            size={20}
            color={colors.text.muted}
          />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Buscar por concepto, nota, cuenta, categoría o meta..."
            placeholderTextColor={colors.text.muted}
            style={{ minWidth: 0 }}
            className="flex-1 text-sm text-text-primary py-1"
          />
          {searchQuery.length > 0 && (
            <Pressable
              onPress={() => setSearchQuery("")}
              className="w-6 h-6 rounded-full bg-surface-700 items-center justify-center"
            >
              <MaterialCommunityIcons
                name="close"
                size={14}
                color={colors.text.secondary}
              />
            </Pressable>
          )}
        </View>

        {/* ── Filtros por Tipo (Todos, Gastos, Ingresos, Metas, Transf.) ── */}
        <View className="flex-row bg-surface-800 p-1 rounded-2xl border border-surface-600 mb-3">
          {[
            { id: "all" as const, label: "Todos" },
            { id: "expense" as const, label: "Gastos" },
            { id: "income" as const, label: "Ingresos" },
            { id: "goals" as const, label: "Metas" },
            { id: "transfer" as const, label: "Transf." },
          ].map((tab) => {
            const active = activityFilter === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActivityFilter(tab.id)}
                className={`flex-1 py-2 rounded-xl items-center ${
                  active ? "bg-primary-600" : ""
                }`}
              >
                <Typography
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  className={`text-xs font-bold ${
                    active ? "text-white" : "text-text-secondary"
                  }`}
                >
                  {tab.label}
                </Typography>
              </Pressable>
            );
          })}
        </View>

        {/* ── Filtro horizontal por Cuenta ────────────────────── */}
        {accounts.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 pb-3"
          >
            <Pressable
              onPress={() => setAccountFilter("all")}
              className={`px-3 py-1.5 rounded-xl border ${
                accountFilter === "all"
                  ? "bg-primary-600 border-primary-600"
                  : "bg-surface-800 border-surface-600"
              }`}
            >
              <Typography
                className={`text-xs font-semibold ${
                  accountFilter === "all" ? "text-white" : "text-text-primary"
                }`}
              >
                Todas las cuentas
              </Typography>
            </Pressable>

            {accounts.map((acc) => {
              const active = accountFilter === acc.id;
              return (
                <Pressable
                  key={acc.id}
                  onPress={() => setAccountFilter(acc.id)}
                  className={`flex-row items-center gap-1.5 px-3 py-1.5 rounded-xl border ${
                    active
                      ? "bg-primary-600 border-primary-600"
                      : "bg-surface-800 border-surface-600"
                  }`}
                >
                  <View
                    className="w-2 h-2 rounded-full"
                    style={{
                      backgroundColor: active ? "#ffffff" : acc.color,
                    }}
                  />
                  <Typography
                    className={`text-xs font-semibold ${
                      active ? "text-white" : "text-text-primary"
                    }`}
                  >
                    {acc.name}
                  </Typography>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {/* ── Tarjeta Resumen del Mes (Separando Ingresos, Gastos y Ahorros en Metas) ── */}
        {monthSearchedTransactions.length > 0 && (
          <Card className="p-3.5 mb-5 gap-2">
            {/* Ingresos */}
            <View className="flex-row items-center justify-between bg-success-500/10 px-3 py-2 rounded-xl border border-success-500/20">
              <View className="flex-row items-center gap-2">
                <MaterialCommunityIcons
                  name="arrow-up-circle-outline"
                  size={16}
                  color={colors.success[500]}
                />
                <Typography variant="caption" muted className="text-xs">
                  Ingresos en {MONTH_NAMES[selectedMonth]}
                </Typography>
              </View>
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-sm font-bold text-success-500"
              >
                + {formatAmount(summary.income, summary.currency)}
              </Typography>
            </View>

            {/* Gastos reales (sin ahorros en metas) */}
            <View className="flex-row items-center justify-between bg-danger-500/10 px-3 py-2 rounded-xl border border-danger-500/20">
              <View className="flex-row items-center gap-2">
                <MaterialCommunityIcons
                  name="arrow-down-circle-outline"
                  size={16}
                  color={colors.danger[500]}
                />
                <Typography variant="caption" muted className="text-xs">
                  Gastos en {MONTH_NAMES[selectedMonth]}
                </Typography>
              </View>
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-sm font-bold text-danger-500"
              >
                - {formatAmount(summary.expense, summary.currency)}
              </Typography>
            </View>

            {/* Ahorros en metas (Separados de los gastos) */}
            <View className="flex-row items-center justify-between bg-primary-600/10 px-3 py-2 rounded-xl border border-primary-600/20">
              <View className="flex-row items-center gap-2">
                <MaterialCommunityIcons
                  name="piggy-bank-outline"
                  size={16}
                  color={colors.primary[600]}
                />
                <Typography variant="caption" muted className="text-xs">
                  Ahorros en metas ({goalTransactions.length})
                </Typography>
              </View>
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-sm font-bold text-primary-600"
              >
                {formatAmount(summary.goalSavings, summary.currency)}
              </Typography>
            </View>
          </Card>
        )}

        {/* ── Contenido Principal del Mes ─────────────────────── */}
        {isLoading ? (
          <View className="py-16 items-center">
            <ActivityIndicator size="large" color={colors.primary[500]} />
          </View>
        ) : visibleGoalTransactions.length === 0 &&
          groupedRegularByDate.length === 0 ? (
          <Card className="p-8 items-center gap-3">
            <View className="w-12 h-12 rounded-2xl bg-primary-600/15 items-center justify-center">
              <MaterialCommunityIcons
                name="calendar-blank-outline"
                size={26}
                color={colors.primary[600]}
              />
            </View>
            <Typography variant="h3" className="text-center">
              Sin movimientos en {MONTH_NAMES[selectedMonth]} {selectedYear}
            </Typography>
            <Typography variant="caption" muted className="text-center">
              Usa las flechas superiores para consultar otros meses o limpia los
              filtros activos.
            </Typography>
          </Card>
        ) : (
          <View className="gap-6">
            {/* ── SECCIÓN 1: Ahorros en Metas del Mes (Separada de Gastos) ── */}
            {visibleGoalTransactions.length > 0 && (
              <View className="gap-2.5">
                <View className="flex-row items-center justify-between px-1">
                  <View className="flex-row items-center gap-2">
                    <MaterialCommunityIcons
                      name="piggy-bank-outline"
                      size={18}
                      color={colors.primary[600]}
                    />
                    <Typography
                      variant="caption"
                      className="font-bold uppercase tracking-wider text-primary-600"
                    >
                      Ahorros en Metas ({visibleGoalTransactions.length})
                    </Typography>
                  </View>
                  <Pressable onPress={() => router.navigate("/goals" as any)}>
                    <Typography className="text-xs font-semibold text-primary-600">
                      Ver metas →
                    </Typography>
                  </Pressable>
                </View>

                {visibleGoalTransactions.map((tx) => {
                  const linkedGoal = tx.goalId ? goalMap[tx.goalId] : null;
                  const originAcc = accountMap[tx.accountId];
                  const isWithdrawal = isGoalWithdrawalTx(tx);
                  const badgeColor = linkedGoal?.color || colors.primary[600];
                  const goalIcon = (linkedGoal?.icon ||
                    "piggy-bank-outline") as keyof typeof MaterialCommunityIcons.glyphMap;

                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => handleOpenTxModal(tx)}
                    >
                      <Card className="p-3.5 flex-row items-center justify-between border border-primary-600/25">
                        <View className="flex-row items-center gap-3 flex-1 mr-3">
                          <View
                            className="w-10 h-10 rounded-2xl items-center justify-center shrink-0"
                            style={{ backgroundColor: `${badgeColor}22` }}
                          >
                            <MaterialCommunityIcons
                              name={goalIcon}
                              size={20}
                              color={badgeColor}
                            />
                          </View>

                          <View className="flex-1 gap-0.5">
                            <Typography
                              numberOfLines={1}
                              className="text-sm font-bold text-text-primary"
                            >
                              {tx.description ||
                                (linkedGoal
                                  ? `Aporte a ${linkedGoal.name}`
                                  : "Ahorro en meta")}
                            </Typography>

                            <View className="flex-row items-center flex-wrap gap-1.5">
                              {linkedGoal && (
                                <View className="px-2 py-0.5 rounded-md bg-primary-600/15">
                                  <Typography className="text-[10px] font-bold text-primary-600">
                                    🎯 {linkedGoal.name}
                                  </Typography>
                                </View>
                              )}

                              {originAcc && tx.accountId !== "direct-goal" && (
                                <Typography
                                  variant="caption"
                                  muted
                                  className="text-[11px]"
                                >
                                  • {originAcc.name}
                                </Typography>
                              )}

                              {tx.authorName && (
                                <Typography
                                  variant="caption"
                                  muted
                                  className="text-[11px]"
                                >
                                  • 👤 {tx.authorName}
                                </Typography>
                              )}
                            </View>

                            <Typography
                              variant="caption"
                              muted
                              className="text-[10px]"
                            >
                              {formatDate(tx.date)}
                              {tx.note ? ` • ${tx.note}` : ""}
                            </Typography>
                          </View>
                        </View>

                        <View className="items-end shrink-0">
                          <Typography
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            className={`text-sm font-bold ${
                              isWithdrawal
                                ? "text-warning-500"
                                : "text-primary-600"
                            }`}
                          >
                            {isWithdrawal ? "Retiro " : "+"}
                            {formatAmount(tx.amount, tx.currency)}
                          </Typography>
                          <Typography
                            variant="caption"
                            muted
                            className="text-[10px]"
                          >
                            {isWithdrawal ? "Retiro de meta" : "Ahorro reservado"}
                          </Typography>
                        </View>
                      </Card>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* ── SECCIÓN 2: Movimientos del Mes (Ingresos, Gastos y Transferencias) ── */}
            {groupedRegularByDate.length > 0 && (
              <View className="gap-4">
                {visibleGoalTransactions.length > 0 && (
                  <View className="flex-row items-center gap-2 px-1 -mb-1">
                    <MaterialCommunityIcons
                      name="format-list-bulleted"
                      size={18}
                      color={colors.text.secondary}
                    />
                    <Typography
                      variant="caption"
                      className="font-bold uppercase tracking-wider text-text-secondary"
                    >
                      Movimientos del Mes ({regularTransactions.length})
                    </Typography>
                  </View>
                )}

                {groupedRegularByDate.map((group) => (
                  <View key={group.dateKey} className="gap-2">
                    <View className="flex-row items-center justify-between px-1">
                      <Typography
                        variant="caption"
                        className="font-bold uppercase tracking-wider text-text-secondary"
                      >
                        {group.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        muted
                        className="text-[11px]"
                      >
                        {group.items.length}{" "}
                        {group.items.length === 1 ? "mov." : "movs."}
                      </Typography>
                    </View>

                    {group.items.map((tx) => {
                      const cat = categoryMap[tx.categoryId];
                      const catDisplayName =
                        tx.categoryNameSnapshot || cat?.name;
                      const catDisplayColor =
                        tx.categoryColorSnapshot || cat?.color;
                      const catDisplayIcon =
                        tx.categoryIconSnapshot || cat?.icon;
                      const originAcc = accountMap[tx.accountId];
                      const destAcc = tx.toAccountId
                        ? accountMap[tx.toAccountId]
                        : null;
                      const isIncome = tx.type === "income";
                      const isTransfer = tx.type === "transfer";
                      const badgeColor =
                        catDisplayColor ||
                        (isIncome
                          ? "#17b26a"
                          : isTransfer
                            ? colors.primary[500]
                            : "#f04438");
                      const iconName = (catDisplayIcon ||
                        (isIncome
                          ? "arrow-up-circle-outline"
                          : isTransfer
                            ? "swap-horizontal"
                            : "arrow-down-circle-outline")) as keyof typeof MaterialCommunityIcons.glyphMap;

                      return (
                        <Pressable
                          key={tx.id}
                          onPress={() => handleOpenTxModal(tx)}
                        >
                          <Card className="p-3.5 flex-row items-center justify-between">
                            <View className="flex-row items-center gap-3 flex-1 mr-3">
                              <View
                                className="w-10 h-10 rounded-2xl items-center justify-center shrink-0"
                                style={{ backgroundColor: `${badgeColor}22` }}
                              >
                                <MaterialCommunityIcons
                                  name={iconName}
                                  size={20}
                                  color={badgeColor}
                                />
                              </View>

                              <View className="flex-1 gap-0.5">
                                <Typography
                                  numberOfLines={1}
                                  className="text-sm font-bold text-text-primary"
                                >
                                  {tx.description ||
                                    catDisplayName ||
                                    "Movimiento"}
                                </Typography>

                                <View className="flex-row items-center flex-wrap gap-1.5">
                                  {originAcc && (
                                    <View className="flex-row items-center gap-1">
                                      <View
                                        className="w-2 h-2 rounded-full"
                                        style={{
                                          backgroundColor: originAcc.color,
                                        }}
                                      />
                                      <Typography
                                        variant="caption"
                                        muted
                                        numberOfLines={1}
                                        className="text-[11px]"
                                      >
                                        {isTransfer && destAcc
                                          ? `${originAcc.name} → ${destAcc.name}`
                                          : originAcc.name}
                                      </Typography>
                                    </View>
                                  )}

                                  {tx.authorName && (
                                    <Typography
                                      variant="caption"
                                      muted
                                      className="text-[11px]"
                                    >
                                      • 👤 {tx.authorName}
                                    </Typography>
                                  )}

                                  {tx.installmentNumber &&
                                    tx.installmentsTotal && (
                                      <View className="px-1.5 py-0.5 rounded bg-primary-600/15">
                                        <Typography className="text-[9px] font-bold text-primary-600">
                                          Cuota {tx.installmentNumber}/
                                          {tx.installmentsTotal}
                                        </Typography>
                                      </View>
                                    )}
                                </View>

                                {tx.note ? (
                                  <Typography
                                    variant="caption"
                                    muted
                                    numberOfLines={1}
                                    className="text-[11px] italic"
                                  >
                                    {tx.note}
                                  </Typography>
                                ) : null}
                              </View>
                            </View>

                            <View className="items-end shrink-0">
                              <Typography
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                className={`text-sm font-bold ${
                                  isIncome
                                    ? "text-success-500"
                                    : isTransfer
                                      ? "text-text-primary"
                                      : "text-danger-500"
                                }`}
                              >
                                {isIncome ? "+" : isTransfer ? "" : "-"}
                                {formatAmount(tx.amount, tx.currency)}
                              </Typography>
                              {catDisplayName && (
                                <Typography
                                  variant="caption"
                                  muted
                                  className="text-[10px]"
                                >
                                  {catDisplayName}
                                </Typography>
                              )}
                            </View>
                          </Card>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}

            {/* Botón Cargar Más si hay más páginas en el mes */}
            {transactionsData?.hasNextPage && (
              <View className="pt-2">
                <Button
                  title="Cargar más movimientos del mes"
                  variant="secondary"
                  onPress={() => setPageSize((prev) => prev + 200)}
                />
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* ── Modal Detalle y Edición de Movimiento ────────────── */}
      <Modal
        visible={Boolean(selectedTx)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedTx(null)}
      >
        <View
          style={{
            flex: 1,
            paddingTop: Math.max(insets.top, 20),
            paddingBottom: Math.max(insets.bottom, 20),
          }}
          className="flex-1 bg-black/60 items-center justify-center px-4"
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSelectedTx(null)}
          />

          {selectedTx && (
            <View className="w-full max-w-sm bg-surface-800 rounded-3xl p-5 border border-surface-600/80 shadow-xl gap-4">
              <View className="flex-row items-center justify-between pb-2 border-b border-surface-600/40">
                <Typography variant="h3">
                  {isEditing ? "Editar movimiento" : "Detalle del movimiento"}
                </Typography>
                <Pressable
                  onPress={() => setSelectedTx(null)}
                  className="w-8 h-8 rounded-full bg-surface-700 items-center justify-center"
                >
                  <MaterialCommunityIcons
                    name="close"
                    size={16}
                    color={colors.text.secondary}
                  />
                </Pressable>
              </View>

              {!isEditing ? (
                <View className="gap-3">
                  <View className="items-center py-2 bg-surface-900 rounded-2xl border border-surface-600/60">
                    <Typography variant="caption" muted>
                      {isGoalSavingsTx(selectedTx)
                        ? isGoalWithdrawalTx(selectedTx)
                          ? "Retiro de Meta de Ahorro"
                          : "Ahorro en Meta"
                        : selectedTx.type === "income"
                          ? "Ingreso"
                          : selectedTx.type === "transfer"
                            ? "Transferencia"
                            : "Gasto"}
                    </Typography>
                    <Typography
                      className={`text-2xl font-bold mt-1 ${
                        isGoalSavingsTx(selectedTx)
                          ? "text-primary-600"
                          : selectedTx.type === "income"
                            ? "text-success-500"
                            : selectedTx.type === "transfer"
                              ? "text-text-primary"
                              : "text-danger-500"
                      }`}
                    >
                      {isGoalSavingsTx(selectedTx)
                        ? "+"
                        : selectedTx.type === "income"
                          ? "+"
                          : selectedTx.type === "transfer"
                            ? ""
                            : "-"}
                      {formatCurrency(selectedTx.amount, selectedTx.currency)}
                    </Typography>
                  </View>

                  <View className="bg-surface-900 p-3.5 rounded-2xl border border-surface-600/60 gap-2.5">
                    <View className="flex-row justify-between">
                      <Typography variant="caption" muted>
                        Concepto
                      </Typography>
                      <Typography
                        numberOfLines={1}
                        className="text-xs font-bold text-text-primary flex-1 text-right ml-3"
                      >
                        {selectedTx.description}
                      </Typography>
                    </View>

                    {selectedTx.goalId && goalMap[selectedTx.goalId] ? (
                      <View className="flex-row justify-between">
                        <Typography variant="caption" muted>
                          Meta de ahorro
                        </Typography>
                        <Typography className="text-xs font-bold text-primary-600">
                          🎯 {goalMap[selectedTx.goalId].name}
                        </Typography>
                      </View>
                    ) : null}

                    {selectedTx.note ? (
                      <View className="flex-row justify-between">
                        <Typography variant="caption" muted>
                          Nota
                        </Typography>
                        <Typography className="text-xs text-text-primary flex-1 text-right ml-3">
                          {selectedTx.note}
                        </Typography>
                      </View>
                    ) : null}

                    {selectedTx.accountId !== "direct-goal" && (
                      <View className="flex-row justify-between">
                        <Typography variant="caption" muted>
                          Cuenta
                        </Typography>
                        <Typography className="text-xs font-semibold text-text-primary">
                          {accountMap[selectedTx.accountId]?.name ?? "Cuenta"}
                        </Typography>
                      </View>
                    )}

                    <View className="flex-row justify-between">
                      <Typography variant="caption" muted>
                        Categoría
                      </Typography>
                      <Typography className="text-xs font-semibold text-text-primary">
                        {selectedTx.categoryNameSnapshot ??
                          categoryMap[selectedTx.categoryId]?.name ??
                          "General"}
                      </Typography>
                    </View>

                    <View className="flex-row justify-between">
                      <Typography variant="caption" muted>
                        Fecha
                      </Typography>
                      <Typography className="text-xs text-text-primary">
                        {formatDate(selectedTx.date)}
                      </Typography>
                    </View>

                    {selectedTx.authorName ? (
                      <View className="flex-row justify-between">
                        <Typography variant="caption" muted>
                          Registrado por
                        </Typography>
                        <Typography className="text-xs text-text-primary">
                          👤 {selectedTx.authorName}
                        </Typography>
                      </View>
                    ) : null}
                  </View>

                  {selectedTx.goalId ? (
                    <Pressable
                      onPress={() => {
                        const gId = selectedTx.goalId;
                        setSelectedTx(null);
                        router.push(`/goals/${gId}`);
                      }}
                      className="bg-surface-900 py-2.5 px-3 rounded-2xl border border-surface-600/60 flex-row items-center justify-center gap-1.5 active:opacity-80"
                    >
                      <MaterialCommunityIcons
                        name="piggy-bank-outline"
                        size={16}
                        color={colors.primary[600]}
                      />
                      <Typography className="text-xs font-semibold text-primary-600">
                        Ir al detalle de la meta
                      </Typography>
                    </Pressable>
                  ) : selectedTx.accountId &&
                    selectedTx.accountId !== "direct-goal" ? (
                    <Pressable
                      onPress={() => {
                        const accId = selectedTx.accountId;
                        setSelectedTx(null);
                        router.push(`/accounts/${accId}`);
                      }}
                      className="bg-surface-900 py-2.5 px-3 rounded-2xl border border-surface-600/60 flex-row items-center justify-center gap-1.5 active:opacity-80"
                    >
                      <MaterialCommunityIcons
                        name="wallet-outline"
                        size={16}
                        color={colors.primary[600]}
                      />
                      <Typography className="text-xs font-semibold text-primary-600">
                        Ir al detalle de la cuenta
                      </Typography>
                    </Pressable>
                  ) : null}

                  {/* Etiquetas, comprobante e historial de modificaciones */}
                  {selectedTx.tags && selectedTx.tags.length > 0 && (
                    <View className="flex-row flex-wrap gap-1.5">
                      {selectedTx.tags.map((tg) => (
                        <View
                          key={tg}
                          className="px-2.5 py-0.5 rounded-full bg-primary-600/15"
                        >
                          <Typography className="text-[11px] font-semibold text-primary-500">
                            #{tg}
                          </Typography>
                        </View>
                      ))}
                    </View>
                  )}

                  {selectedTx.receiptUri && (
                    <View className="flex-row items-center gap-2 bg-surface-900 px-3 py-2 rounded-xl border border-surface-600/50">
                      <MaterialCommunityIcons
                        name="paperclip"
                        size={15}
                        color={colors.success[500]}
                      />
                      <Typography
                        variant="caption"
                        className="text-xs text-text-primary flex-1"
                        numberOfLines={1}
                      >
                        Comprobante adjunto
                      </Typography>
                    </View>
                  )}

                  {selectedTx.editHistory && selectedTx.editHistory.length > 0 && (
                    <View className="bg-surface-900 p-3 rounded-2xl border border-surface-600/50 gap-1">
                      <Typography
                        variant="caption"
                        muted
                        className="text-[10px] font-bold uppercase"
                      >
                        Historial de cambios ({selectedTx.editHistory.length})
                      </Typography>
                      {selectedTx.editHistory.slice(0, 3).map((entry, idx) => (
                        <Typography
                          key={`${entry.editedAt}-${idx}`}
                          variant="caption"
                          muted
                          className="text-[11px]"
                        >
                          • {entry.editorName}: {entry.summary}
                        </Typography>
                      ))}
                    </View>
                  )}

                  <View className="flex-row gap-2 pt-1">
                    <Button
                      title="Editar"
                      variant="secondary"
                      className="flex-1"
                      onPress={() => setIsEditing(true)}
                    />
                    <Button
                      title="Duplicar"
                      variant="secondary"
                      className="flex-1"
                      loading={createTxMutation.isPending}
                      onPress={() => {
                        const todayIso = new Date().toISOString().slice(0, 10);
                        createTxMutation.mutate(
                          {
                            accountId: selectedTx.accountId,
                            categoryId: selectedTx.categoryId,
                            type: selectedTx.type,
                            amount: selectedTx.amount,
                            amountCents: selectedTx.amountCents,
                            currency: selectedTx.currency,
                            description: selectedTx.description,
                            note: selectedTx.note,
                            date: todayIso,
                            toAccountId: selectedTx.toAccountId,
                            toAmount: selectedTx.toAmount,
                            goalId: selectedTx.goalId,
                            tags: selectedTx.tags,
                          },
                          {
                            onSuccess: () => setSelectedTx(null),
                          },
                        );
                      }}
                    />
                    <Button
                      title="Eliminar"
                      variant="danger"
                      className="flex-1"
                      onPress={() => setShowDeleteConfirm(true)}
                    />
                  </View>
                </View>
              ) : (
                <View className="gap-3">
                  <View className="gap-1">
                    <Typography variant="label" className="text-xs">
                      Concepto
                    </Typography>
                    <TextInput
                      value={editDesc}
                      onChangeText={setEditDesc}
                      style={{ minWidth: 0 }}
                      className="bg-surface-900 p-3 rounded-2xl border border-surface-600 text-text-primary text-sm"
                      placeholderTextColor={colors.text.muted}
                    />
                  </View>

                  <View className="gap-1">
                    <Typography variant="label" className="text-xs">
                      Importe ({selectedTx.currency})
                    </Typography>
                    <TextInput
                      value={editAmountStr}
                      onChangeText={(txt) =>
                        setEditAmountStr(formatMoneyInput(txt))
                      }
                      keyboardType="decimal-pad"
                      style={{ minWidth: 0, fontFamily: "Inter_700Bold" }}
                      className="bg-surface-900 p-3 rounded-2xl border border-surface-600 text-text-primary text-lg font-bold"
                      placeholderTextColor={colors.text.muted}
                    />
                  </View>

                  <View className="gap-1">
                    <Typography variant="label" className="text-xs">
                      Nota (opcional)
                    </Typography>
                    <TextInput
                      value={editNote}
                      onChangeText={setEditNote}
                      style={{ minWidth: 0 }}
                      className="bg-surface-900 p-3 rounded-2xl border border-surface-600 text-text-primary text-sm"
                      placeholderTextColor={colors.text.muted}
                    />
                  </View>

                  <View className="flex-row gap-2.5 pt-2">
                    <Button
                      title="Cancelar"
                      variant="secondary"
                      className="flex-1"
                      onPress={() => setIsEditing(false)}
                    />
                    <Button
                      title="Guardar"
                      className="flex-1"
                      onPress={handleSaveEdit}
                      loading={updateTxMutation.isPending}
                    />
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      </Modal>

      {/* Confirmación de eliminación */}
      <ConfirmModal
        visible={showDeleteConfirm}
        title="¿Eliminar movimiento?"
        message="Esta acción eliminará el movimiento y revertirá automáticamente su impacto en el saldo de la cuenta o meta vinculada."
        confirmText="Eliminar"
        cancelText="Volver"
        confirmVariant="danger"
        icon="trash-can-outline"
        loading={deleteTxMutation.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </SafeAreaView>
  );
}
