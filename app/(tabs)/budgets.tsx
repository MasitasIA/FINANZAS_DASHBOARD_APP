import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Card, Typography } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";
import { useBudgets, useDeleteBudget, useSetBudget } from "@/hooks/useBudgets";
import { useCategories } from "@/hooks/useCategories";
import {
  formatCurrency,
  formatMoneyInput,
  formatMoneyPrivacy,
  numberToMoneyInput,
  parseMoneyInput,
} from "@/utils/formatters";
import {
  analyzeBudgetBurnRate,
  detectBudgetAnomalies,
  generateBudgetRecommendations,
} from "@/utils/smart-budgets";
import type { BudgetPeriod, Currency } from "@/types";

const CURRENCIES: Currency[] = ["ARS", "USD", "EUR"];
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

export default function BudgetsScreen() {
  const { colors } = useAppTheme();
  const toggleSidebar = useThemeStore((s) => s.toggleSidebar);
  const preferredCurrency = useThemeStore((s) => s.defaultCurrency);
  const privacyMode = useThemeStore((s) => s.privacyMode);

  const now = useMemo(() => new Date(), []);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1); // 1-12
  const [currency, setCurrency] = useState<Currency>(preferredCurrency || "ARS");
  const [showModal, setShowModal] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState<BudgetPeriod>("monthly");

  const { data: budgetsData, isLoading } = useBudgets(
    currency,
    selectedMonth,
    selectedYear,
  );
  const { data: categoriesData } = useCategories();
  const setBudgetMutation = useSetBudget();
  const deleteBudgetMutation = useDeleteBudget();

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const isCurrentPeriod =
    selectedYear === now.getFullYear() && selectedMonth === now.getMonth() + 1;

  const allBudgets = useMemo(
    () => budgetsData?.data ?? [],
    [budgetsData?.data],
  );
  const budgets = useMemo(
    () => allBudgets.filter((b) => b.currency === currency),
    [allBudgets, currency],
  );
  const expenseCategories = useMemo(
    () =>
      (categoriesData?.data ?? []).filter(
        (c) => c.type === "expense" && c.id !== "cat-balance-adjustment",
      ),
    [categoriesData?.data],
  );

  const totals = useMemo(() => {
    const totalLimit = budgets.reduce((acc, b) => acc + b.amount, 0);
    const totalSpent = budgets.reduce(
      (acc, b) => acc + (b.spentAmount ?? 0),
      0,
    );
    const pct = totalLimit > 0 ? Math.round((totalSpent / totalLimit) * 100) : 0;
    return { totalLimit, totalSpent, pct };
  }, [budgets]);

  // Inteligencia de presupuestos: burn-rate predictivo, anomalías y recomendaciones históricas
  const predictiveAlerts = useMemo(() => {
    if (!isCurrentPeriod) return [];
    return budgets
      .map((b) => analyzeBudgetBurnRate(b, now))
      .filter((a) => a.riskLevel === "danger" || a.projectedOverrunCents > 0);
  }, [budgets, isCurrentPeriod, now]);

  const budgetAnomalies = useMemo(
    () => detectBudgetAnomalies(budgets),
    [budgets],
  );

  const budgetRecommendations = useMemo(
    () => generateBudgetRecommendations(budgets),
    [budgets],
  );

  const fmt = (val: number) => formatMoneyPrivacy(val, currency, privacyMode);

  const handleOpenModal = (catId?: string, currentAmount?: number) => {
    const fallbackId = catId || expenseCategories[0]?.id || "";
    setSelectedCatId(fallbackId);
    const existing = budgets.find((b) => b.categoryId === fallbackId);
    setSelectedPeriod(existing?.period === "weekly" ? "weekly" : "monthly");
    if (currentAmount !== undefined) {
      setAmountStr(numberToMoneyInput(currentAmount));
    } else {
      setAmountStr(existing ? numberToMoneyInput(existing.amount) : "");
    }
    setShowModal(true);
  };

  const handleSave = () => {
    if (!selectedCatId || !amountStr) return;
    const parsed = parseMoneyInput(amountStr);
    if (isNaN(parsed) || parsed <= 0) return;

    setBudgetMutation.mutate(
      {
        categoryId: selectedCatId,
        period: selectedPeriod,
        currency,
        amount: parsed,
      },
      {
        onSuccess: () => setShowModal(false),
      },
    );
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 pb-10"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ─────────────────────────────────────────── */}
        <View className="flex-row items-center justify-between pt-6 pb-4">
          <View className="flex-row items-center gap-3 flex-1 mr-2">
            <Pressable
              onPress={toggleSidebar}
              className="w-10 h-10 rounded-2xl bg-surface-800 border border-surface-600/80 items-center justify-center active:opacity-80"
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
                Presupuestos
              </Typography>
              <Typography variant="caption" muted className="text-xs">
                Control de límites mensuales por categoría
              </Typography>
            </View>
          </View>

          <Button
            title="+ Nuevo"
            size="sm"
            onPress={() => handleOpenModal()}
          />
        </View>

        {/* Selector de Período (Mes y Año) */}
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
              {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
            </Typography>
            {!isCurrentPeriod && (
              <Pressable
                onPress={() => {
                  setSelectedYear(now.getFullYear());
                  setSelectedMonth(now.getMonth() + 1);
                }}
              >
                <Typography className="text-[11px] font-semibold text-primary-600">
                  Volver al mes actual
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

        {/* Selector de moneda y acceso al simulador */}
        <View className="flex-row items-center justify-between mb-4">
          <View className="flex-row bg-surface-800 p-1 rounded-xl border border-surface-600">
            {CURRENCIES.map((cur) => {
              const active = currency === cur;
              return (
                <Pressable
                  key={cur}
                  onPress={() => setCurrency(cur)}
                  className={`px-3 py-1 rounded-lg ${
                    active ? "bg-primary-600" : ""
                  }`}
                >
                  <Typography
                    className={`text-xs font-bold ${
                      active ? "text-white" : "text-text-secondary"
                    }`}
                  >
                    {cur}
                  </Typography>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={() => router.navigate("/simulator" as any)}
            className="flex-row items-center gap-1.5 px-3 py-2 rounded-xl bg-primary-600/15 border border-primary-600/30 active:opacity-80"
          >
            <MaterialCommunityIcons
              name="calculator-variant-outline"
              size={16}
              color={colors.primary[600]}
            />
            <Typography className="text-xs font-bold text-primary-600">
              Ir al Simulador
            </Typography>
          </Pressable>
        </View>

        {/* Resumen consolidado de presupuestos */}
        <Card className="p-4 mb-5 gap-3">
          <View className="flex-row items-center justify-between">
            <View>
              <Typography variant="caption" muted>
                Consumo global del mes ({currency})
              </Typography>
              <Typography variant="h2" className="mt-0.5">
                {fmt(totals.totalSpent)}{" "}
                <Typography variant="caption" muted>
                  / {fmt(totals.totalLimit)}
                </Typography>
              </Typography>
            </View>
            <View
              className={`px-3 py-1 rounded-full ${
                totals.pct >= 100
                  ? "bg-danger-500/15"
                  : totals.pct >= 80
                    ? "bg-warning-500/15"
                    : "bg-success-500/15"
              }`}
            >
              <Typography
                className={`text-xs font-bold ${
                  totals.pct >= 100
                    ? "text-danger-500"
                    : totals.pct >= 80
                      ? "text-warning-500"
                      : "text-success-500"
                }`}
              >
                {totals.pct}% usado
              </Typography>
            </View>
          </View>

          <View className="h-2.5 w-full bg-surface-700 rounded-full overflow-hidden">
            <View
              className={`h-full rounded-full ${
                totals.pct >= 100
                  ? "bg-danger-500"
                  : totals.pct >= 80
                    ? "bg-warning-500"
                    : "bg-success-500"
              }`}
              style={{ width: `${Math.min(100, totals.pct)}%` }}
            />
          </View>
        </Card>

        {/* Alertas predictivas de ritmo de gasto (Burn-Rate) */}
        {predictiveAlerts.length > 0 && (
          <Card className="p-3.5 mb-4 gap-2 bg-warning-500/10 border border-warning-500/30">
            <View className="flex-row items-center gap-2">
              <MaterialCommunityIcons
                name="trending-up"
                size={18}
                color={colors.warning[500]}
              />
              <Typography className="text-xs font-bold text-warning-500">
                Alerta predictiva de ritmo de gasto
              </Typography>
            </View>
            {predictiveAlerts.slice(0, 3).map((al) => (
              <Typography
                key={al.budgetId}
                variant="caption"
                className="text-text-primary text-xs"
              >
                • <Typography className="font-bold text-xs">{al.categoryName}</Typography>: al ritmo actual cerrarías en{" "}
                <Typography className="font-bold text-danger-500 text-xs">
                  {fmt(al.projectedTotal)} ({al.projectedPercentage}%)
                </Typography>
                {al.projectedOverrun > 0 ? ` (+${fmt(al.projectedOverrun)} exceso)` : ""}
              </Typography>
            ))}
          </Card>
        )}

        {/* Anomalías de gasto inusual */}
        {budgetAnomalies.length > 0 && (
          <Card className="p-3.5 mb-4 gap-2 bg-danger-500/10 border border-danger-500/30">
            <View className="flex-row items-center gap-2">
              <MaterialCommunityIcons
                name="alert-decagram-outline"
                size={18}
                color={colors.danger[500]}
              />
              <Typography className="text-xs font-bold text-danger-500">
                Aumentos inusuales detectados
              </Typography>
            </View>
            {budgetAnomalies.slice(0, 2).map((an) => (
              <Typography
                key={an.budgetId}
                variant="caption"
                className="text-text-primary text-xs"
              >
                • <Typography className="font-bold text-xs">{an.categoryName}</Typography>: {an.reason} ({fmt(an.spentAmount)} vs base {fmt(an.baselineAmount)})
              </Typography>
            ))}
          </Card>
        )}

        {/* Recomendaciones basadas en historial (1 toque para aplicar) */}
        {budgetRecommendations.length > 0 && (
          <Card className="p-3.5 mb-4 gap-2.5 border border-primary-500/25">
            <View className="flex-row items-center gap-2">
              <MaterialCommunityIcons
                name="lightbulb-on-outline"
                size={18}
                color={colors.primary[500]}
              />
              <Typography className="text-xs font-bold text-primary-500">
                Sugerencias según tu historial (3 meses)
              </Typography>
            </View>
            {budgetRecommendations.slice(0, 2).map((rec) => (
              <View
                key={rec.budgetId}
                className="flex-row items-center justify-between gap-2 pt-1 border-t border-surface-600/30"
              >
                <View className="flex-1">
                  <Typography className="text-xs font-semibold text-text-primary">
                    {rec.categoryName}: sugerido {fmt(rec.recommendedBudget)}
                  </Typography>
                  <Typography variant="caption" muted className="text-[11px]">
                    Promedio real: {fmt(rec.historicalAvg)}
                  </Typography>
                </View>
                <Pressable
                  onPress={() =>
                    setBudgetMutation.mutate({
                      categoryId: rec.categoryId,
                      currency: rec.currency,
                      amount: rec.recommendedBudget,
                    })
                  }
                  className="px-3 py-1.5 rounded-xl bg-primary-600/15"
                >
                  <Typography className="text-xs font-bold text-primary-500">
                    Aplicar
                  </Typography>
                </Pressable>
              </View>
            ))}
          </Card>
        )}

        {/* Lista de presupuestos */}
        {isLoading ? (
          <View className="py-12 items-center">
            <ActivityIndicator size="large" color={colors.primary[500]} />
          </View>
        ) : budgets.length === 0 ? (
          <Card className="p-8 items-center gap-3">
            <View className="w-12 h-12 rounded-2xl bg-primary-600/15 items-center justify-center">
              <MaterialCommunityIcons
                name="chart-arc"
                size={26}
                color={colors.primary[600]}
              />
            </View>
            <Typography variant="h3" className="text-center">
              Sin presupuestos en {currency}
            </Typography>
            <Typography variant="caption" muted className="text-center">
              Configura límites de gasto por rubro para recibir alertas al 80% y
              100%, o usa el Simulador para aplicar la regla 50/30/20.
            </Typography>
            <View className="flex-row gap-2 pt-2">
              <Button
                title="Crear presupuesto"
                size="sm"
                onPress={() => handleOpenModal()}
              />
              <Button
                title="Simular 50/30/20"
                size="sm"
                variant="secondary"
                onPress={() => router.navigate("/simulator" as any)}
              />
            </View>
          </Card>
        ) : (
          <View className="gap-3">
            {budgets.map((b) => {
              const spent = b.spentAmount ?? 0;
              const limitAmount = b.amount;
              const pct =
                b.percentage ??
                (limitAmount > 0 ? Math.round((spent / limitAmount) * 100) : 0);
              const isDanger = pct >= 100;
              const isWarning = pct >= 80 && pct < 100;

              return (
                <Pressable
                  key={b.id}
                  onPress={() => handleOpenModal(b.categoryId, b.amount)}
                >
                  <Card className="p-4 gap-2.5">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2.5 flex-1 mr-2">
                        <View
                          className="w-9 h-9 rounded-xl items-center justify-center"
                          style={{
                            backgroundColor: `${b.categoryColor || colors.primary[500]}20`,
                          }}
                        >
                          <MaterialCommunityIcons
                            name={
                              (b.categoryIcon as keyof typeof MaterialCommunityIcons.glyphMap) ||
                              "tag"
                            }
                            size={18}
                            color={b.categoryColor || colors.primary[500]}
                          />
                        </View>
                        <View className="flex-1">
                          <Typography className="font-bold text-sm text-text-primary">
                            {b.categoryName || "Categoría"}
                          </Typography>
                          <Typography
                            variant="caption"
                            muted
                            className="text-[11px]"
                          >
                            Toca para editar o eliminar límite
                          </Typography>
                        </View>
                      </View>

                      <View
                        className={`px-2.5 py-0.5 rounded-full ${
                          isDanger
                            ? "bg-danger-500/15"
                            : isWarning
                              ? "bg-warning-500/15"
                              : "bg-success-500/15"
                        }`}
                      >
                        <Typography
                          className={`text-xs font-bold ${
                            isDanger
                              ? "text-danger-500"
                              : isWarning
                                ? "text-warning-500"
                                : "text-success-500"
                          }`}
                        >
                          {pct}%
                        </Typography>
                      </View>
                    </View>

                    <View className="h-2 w-full bg-surface-700 rounded-full overflow-hidden">
                      <View
                        className={`h-full rounded-full ${
                          isDanger
                            ? "bg-danger-500"
                            : isWarning
                              ? "bg-warning-500"
                              : "bg-success-500"
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </View>

                    <View className="flex-row items-center justify-between">
                      <Typography variant="caption" muted className="text-xs">
                        Gastado:{" "}
                        <Typography className="text-xs font-semibold text-text-primary">
                          {formatCurrency(spent, b.currency)}
                        </Typography>
                      </Typography>
                      <Typography variant="caption" muted className="text-xs">
                        Límite:{" "}
                        <Typography className="text-xs font-semibold text-text-primary">
                          {formatCurrency(limitAmount, b.currency)}
                        </Typography>
                      </Typography>
                    </View>

                    {b.previousSpentAmount !== undefined && (
                      <View className="flex-row items-center justify-between pt-1.5 border-t border-surface-600/40">
                        <Typography
                          variant="caption"
                          muted
                          className="text-[11px]"
                        >
                          Mes anterior:{" "}
                          {formatCurrency(b.previousSpentAmount, b.currency)}
                        </Typography>
                        {b.momChangePercent != null && (
                          <View
                            className={`px-2 py-0.5 rounded-md ${
                              b.momChangePercent > 0
                                ? "bg-danger-500/15"
                                : "bg-success-500/15"
                            }`}
                          >
                            <Typography
                              className={`text-[10px] font-bold ${
                                b.momChangePercent > 0
                                  ? "text-danger-500"
                                  : "text-success-500"
                              }`}
                            >
                              {b.momChangePercent > 0 ? "+" : ""}
                              {b.momChangePercent}% vs mes ant.
                            </Typography>
                          </View>
                        )}
                      </View>
                    )}
                  </Card>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Modal Configurar Presupuesto */}
      <Modal
        visible={showModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowModal(false)}
      >
        <Pressable
          onPress={() => setShowModal(false)}
          className="flex-1 bg-black/50 items-center justify-center px-5"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-surface-800 rounded-3xl p-5 border border-surface-600/80 shadow-lg gap-4"
          >
            <View className="flex-row items-center justify-between">
              <View>
                <Typography variant="h3">Configurar presupuesto</Typography>
                <Typography variant="caption" muted className="text-xs">
                  Establece un límite {selectedPeriod === "weekly" ? "semanal" : "mensual"} en {currency}
                </Typography>
              </View>
              <Pressable
                onPress={() => setShowModal(false)}
                className="w-8 h-8 rounded-full bg-surface-700 items-center justify-center active:opacity-80"
              >
                <MaterialCommunityIcons
                  name="close"
                  size={16}
                  color={colors.text.secondary}
                />
              </Pressable>
            </View>

            {/* Período: Mensual vs Semanal */}
            <View className="flex-row gap-2">
              {(["monthly", "weekly"] as const).map((p) => (
                <Pressable
                  key={p}
                  onPress={() => setSelectedPeriod(p)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selectedPeriod === p }}
                  className={`flex-1 py-2 rounded-xl border items-center ${
                    selectedPeriod === p
                      ? "bg-primary-600 border-primary-600"
                      : "bg-surface-700/60 border-surface-600"
                  }`}
                >
                  <Typography
                    className={`text-xs font-bold ${
                      selectedPeriod === p ? "text-white" : "text-text-primary"
                    }`}
                  >
                    {p === "monthly" ? "Mensual" : "Semanal"}
                  </Typography>
                </Pressable>
              ))}
            </View>

            <View className="gap-1.5">
              <Typography variant="label" className="text-xs">
                Selecciona categoría
              </Typography>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2 py-1"
              >
                {expenseCategories.map((cat) => {
                  const isSel = selectedCatId === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => {
                        setSelectedCatId(cat.id);
                        const existing = budgets.find(
                          (b) => b.categoryId === cat.id,
                        );
                        setAmountStr(
                          existing ? numberToMoneyInput(existing.amount) : "",
                        );
                      }}
                      className={`flex-row items-center px-3 py-2 rounded-2xl gap-2 border ${
                        isSel
                          ? "bg-primary-600 border-primary-600"
                          : "bg-surface-700/60 border-transparent"
                      }`}
                    >
                      <MaterialCommunityIcons
                        name={
                          (cat.icon as keyof typeof MaterialCommunityIcons.glyphMap) ||
                          "tag"
                        }
                        size={14}
                        color={isSel ? colors.white : cat.color}
                      />
                      <Typography
                        className={`text-xs ${
                          isSel
                            ? "font-semibold text-white"
                            : "text-text-primary"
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
              <Typography variant="label" className="text-xs">
                Monto límite mensual ({currency})
              </Typography>
              <TextInput
                value={amountStr}
                onChangeText={(txt) => setAmountStr(formatMoneyInput(txt))}
                placeholder="0,00"
                placeholderTextColor={colors.text.muted}
                keyboardType="decimal-pad"
                className="bg-surface-700/60 p-3 rounded-2xl text-text-primary text-xl font-bold"
                style={{ fontFamily: "Inter_700Bold" }}
              />
            </View>

            <View className="gap-2 pt-2">
              <Button
                title={
                  budgets.some((b) => b.categoryId === selectedCatId)
                    ? "Actualizar presupuesto"
                    : "Guardar presupuesto"
                }
                onPress={handleSave}
                loading={setBudgetMutation.isPending}
              />

              {Boolean(budgets.find((b) => b.categoryId === selectedCatId)) && (
                <Button
                  title="Eliminar presupuesto"
                  variant="danger"
                  onPress={() => {
                    const existing = budgets.find(
                      (b) => b.categoryId === selectedCatId,
                    );
                    if (existing) {
                      deleteBudgetMutation.mutate(existing.id, {
                        onSuccess: () => setShowModal(false),
                      });
                    }
                  }}
                  loading={deleteBudgetMutation.isPending}
                />
              )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
