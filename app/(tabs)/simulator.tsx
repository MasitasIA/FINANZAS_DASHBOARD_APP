import React, { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Card, PieChart, Typography } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";
import { useCategories } from "@/hooks/useCategories";
import { useBudgets, useSetBudget } from "@/hooks/useBudgets";
import { useRecurringExpenses } from "@/hooks/useRecurringExpenses";
import { useInstallments } from "@/hooks/useInstallments";
import { useGoals } from "@/hooks/useGoals";
import {
  formatCurrency,
  formatMoneyInput,
  numberToMoneyInput,
  parseMoneyInput,
} from "@/utils/formatters";
import type { Currency } from "@/types";

type PresetType = "real" | "50-30-20" | "60-10-30";

const CURRENCIES: Currency[] = ["ARS", "USD", "EUR"];

const ESSENTIAL_CATEGORY_IDS = new Set([
  "cat-food",
  "cat-housing",
  "cat-transport",
  "cat-services",
  "cat-health",
  "cat-studies",
]);

export default function BudgetSimulatorScreen() {
  const { colors } = useAppTheme();
  const toggleSidebar = useThemeStore((s) => s.toggleSidebar);
  const preferredCurrency = useThemeStore((s) => s.defaultCurrency);

  const [currency, setCurrency] = useState<Currency>(preferredCurrency || "ARS");
  const [activePreset, setActivePreset] = useState<PresetType>("real");
  const [customIncomeInput, setCustomIncomeInput] = useState<string | null>(
    null,
  );
  const [extraSimulatedExpense, setExtraSimulatedExpense] =
    useState<string>("0");
  const [includeFixedCommitments, setIncludeFixedCommitments] =
    useState<boolean>(true);
  const [categoryOverrides, setCategoryOverrides] = useState<
    Record<string, number>
  >({});
  const [appliedSuccess, setAppliedSuccess] = useState(false);

  const { data: categoriesData } = useCategories();
  const { data: budgetsData } = useBudgets();
  const { data: recurringData } = useRecurringExpenses();
  const { data: installmentsData } = useInstallments("active");
  const { data: goalsData } = useGoals();
  const setBudgetMutation = useSetBudget();

  const expenseCategories = useMemo(
    () => (categoriesData?.data ?? []).filter((c) => c.type === "expense"),
    [categoriesData?.data],
  );
  const budgets = useMemo(
    () => (budgetsData?.data ?? []).filter((b) => b.currency === currency),
    [budgetsData?.data, currency],
  );
  const recurringItems = useMemo(
    () =>
      (recurringData?.data ?? []).filter(
        (r) => r.isActive && r.currency === currency,
      ),
    [recurringData?.data, currency],
  );
  const activeInstallments = useMemo(
    () => installmentsData?.data ?? [],
    [installmentsData?.data],
  );
  const activeGoals = useMemo(
    () =>
      (goalsData?.data ?? []).filter(
        (g) => g.status === "active" && g.currency === currency,
      ),
    [goalsData?.data, currency],
  );

  // Ingreso mensual fijo real según ingresos automáticos configurados
  const realMonthlyIncome = useMemo(() => {
    const sum = recurringItems
      .filter((r) => r.type === "income")
      .reduce((acc, r) => {
        if (r.frequency === "weekly") return acc + r.amount * 4;
        if (r.frequency === "yearly") return acc + r.amount / 12;
        return acc + r.amount;
      }, 0);
    return sum > 0 ? Math.round(sum) : currency === "ARS" ? 1200000 : 1500;
  }, [recurringItems, currency]);

  // Gastos automáticos mensuales reales + cuotas de tarjeta activas
  const fixedMonthlyCommitments = useMemo(() => {
    const recExpenses = recurringItems
      .filter((r) => r.type === "expense")
      .reduce((acc, r) => {
        if (r.frequency === "weekly") return acc + r.amount * 4;
        if (r.frequency === "yearly") return acc + r.amount / 12;
        return acc + r.amount;
      }, 0);

    const installmentsMonthly =
      currency === "ARS"
        ? activeInstallments.reduce(
            (acc, inst) => acc + inst.installmentAmount,
            0,
          )
        : 0;

    return Math.round(recExpenses + installmentsMonthly);
  }, [recurringItems, activeInstallments, currency]);

  const incomeInput =
    customIncomeInput ?? numberToMoneyInput(realMonthlyIncome);
  const setIncomeInput = (val: string) =>
    setCustomIncomeInput(formatMoneyInput(val));

  const simulatedCategories = useMemo(() => {
    const nextMap: Record<string, number> = {};
    expenseCategories.forEach((cat) => {
      if (categoryOverrides[cat.id] !== undefined) {
        nextMap[cat.id] = categoryOverrides[cat.id];
      } else {
        const existing = budgets.find((b) => b.categoryId === cat.id);
        nextMap[cat.id] = existing ? Math.round(existing.amount) : 0;
      }
    });
    return nextMap;
  }, [expenseCategories, budgets, categoryOverrides]);

  const simulatedIncome = useMemo(() => {
    const parsed = parseMoneyInput(incomeInput);
    return isNaN(parsed) || parsed < 0 ? 0 : parsed;
  }, [incomeInput]);

  const extraExpenseAmount = useMemo(() => {
    const parsed = parseMoneyInput(extraSimulatedExpense);
    return isNaN(parsed) || parsed < 0 ? 0 : parsed;
  }, [extraSimulatedExpense]);

  // Aplicar plantilla 50/30/20 o 60/10/30 o Datos Reales
  const handleApplyPreset = (preset: PresetType) => {
    setActivePreset(preset);
    setAppliedSuccess(false);

    if (preset === "real") {
      setCategoryOverrides({});
      return;
    }

    const baseIncome = simulatedIncome > 0 ? simulatedIncome : realMonthlyIncome;
    const fixedDeduction = includeFixedCommitments
      ? fixedMonthlyCommitments
      : 0;
    const needsShare = preset === "50-30-20" ? 0.5 : 0.6;
    const wantsShare = preset === "50-30-20" ? 0.3 : 0.1;

    const availableForNeeds = Math.max(
      0,
      baseIncome * needsShare - fixedDeduction,
    );
    const availableForWants = Math.max(0, baseIncome * wantsShare);

    const essentialCats = expenseCategories.filter((c) =>
      ESSENTIAL_CATEGORY_IDS.has(c.id),
    );
    const lifestyleCats = expenseCategories.filter(
      (c) => !ESSENTIAL_CATEGORY_IDS.has(c.id),
    );

    const perEssential =
      essentialCats.length > 0
        ? Math.round(availableForNeeds / essentialCats.length)
        : 0;
    const perLifestyle =
      lifestyleCats.length > 0
        ? Math.round(availableForWants / lifestyleCats.length)
        : 0;

    const nextMap: Record<string, number> = {};
    expenseCategories.forEach((cat) => {
      nextMap[cat.id] = ESSENTIAL_CATEGORY_IDS.has(cat.id)
        ? perEssential
        : perLifestyle;
    });
    setCategoryOverrides(nextMap);
  };

  const adjustCategoryAmount = (categoryId: string, delta: number) => {
    setAppliedSuccess(false);
    setCategoryOverrides((prev) => {
      const current = simulatedCategories[categoryId] ?? 0;
      const next = Math.max(0, Math.round(current + delta));
      return { ...prev, [categoryId]: next };
    });
  };

  const setCategoryDirectAmount = (categoryId: string, text: string) => {
    setAppliedSuccess(false);
    const parsed = parseMoneyInput(formatMoneyInput(text));
    setCategoryOverrides((prev) => ({
      ...prev,
      [categoryId]: isNaN(parsed) ? 0 : Math.round(parsed),
    }));
  };

  // Totales de la simulación
  const totalCategoryBudgets = useMemo(
    () =>
      Object.values(simulatedCategories).reduce((acc, val) => acc + val, 0),
    [simulatedCategories],
  );

  const effectiveFixed = includeFixedCommitments ? fixedMonthlyCommitments : 0;
  const totalSimulatedOutflow =
    effectiveFixed + totalCategoryBudgets + extraExpenseAmount;
  const projectedSavings = simulatedIncome - totalSimulatedOutflow;
  const savingsRatePct =
    simulatedIncome > 0
      ? Math.round((projectedSavings / simulatedIncome) * 100)
      : 0;

  // Datos para gráfico circular de distribución simulada
  const pieSlices = useMemo(() => {
    const slices = [];
    if (effectiveFixed > 0) {
      slices.push({
        id: "fixed",
        label: "Fijos y Cuotas",
        value: effectiveFixed,
        color: "#f79009",
      });
    }
    if (totalCategoryBudgets > 0) {
      slices.push({
        id: "budgets",
        label: "Presupuestos",
        value: totalCategoryBudgets,
        color: colors.primary[600],
      });
    }
    if (extraExpenseAmount > 0) {
      slices.push({
        id: "extra",
        label: "Nuevo Gasto",
        value: extraExpenseAmount,
        color: "#9e77ed",
      });
    }
    if (projectedSavings > 0) {
      slices.push({
        id: "savings",
        label: "Ahorro Libre",
        value: projectedSavings,
        color: "#17b26a",
      });
    }
    return slices;
  }, [
    effectiveFixed,
    totalCategoryBudgets,
    extraExpenseAmount,
    projectedSavings,
    colors.primary,
  ]);

  // Guardar los montos simulados como presupuestos reales en D1
  const handleApplyToRealBudgets = async () => {
    const entries = Object.entries(simulatedCategories).filter(
      ([, amount]) => amount > 0,
    );
    if (entries.length === 0) return;

    for (const [categoryId, amount] of entries) {
      await setBudgetMutation.mutateAsync({
        categoryId,
        currency,
        amount,
      });
    }
    setAppliedSuccess(true);
  };

  const stepUnit = currency === "ARS" ? 15000 : 50;

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 pb-10"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header Compacto sin Desborde ── */}
        <View className="pt-6 pb-4 gap-2">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2.5 flex-1 mr-2">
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
              <Typography
                variant="h1"
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-2xl flex-1"
              >
                Simulador
              </Typography>
            </View>

            <View className="flex-row bg-surface-800 p-1 rounded-xl border border-surface-600 shrink-0">
              {CURRENCIES.map((cur) => {
                const active = currency === cur;
                return (
                  <Pressable
                    key={cur}
                    onPress={() => {
                      setCurrency(cur);
                      setCustomIncomeInput(null);
                      setCategoryOverrides({});
                      setActivePreset("real");
                    }}
                    className={`px-2.5 py-1 rounded-lg ${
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
          </View>

          <Typography variant="caption" muted className="text-xs px-1">
            Proyecta tus presupuestos mensuales, gastos fijos y capacidad de
            ahorro
          </Typography>
        </View>

        {/* ── Tarjeta 1: Diagnóstico en Vivo (Apilado vertical para números grandes) ── */}
        <Card className="p-4 mb-4 gap-3 border border-surface-600/80">
          <View className="flex-row items-center gap-2.5">
            <View
              className={`w-9 h-9 rounded-xl items-center justify-center shrink-0 ${
                projectedSavings < 0
                  ? "bg-danger-500/15"
                  : savingsRatePct >= 20
                    ? "bg-success-500/15"
                    : "bg-warning-500/15"
              }`}
            >
              <MaterialCommunityIcons
                name={
                  projectedSavings < 0
                    ? "alert-octagon-outline"
                    : savingsRatePct >= 20
                      ? "check-decagram-outline"
                      : "scale-balance"
                }
                size={20}
                color={
                  projectedSavings < 0
                    ? colors.danger[500]
                    : savingsRatePct >= 20
                      ? colors.success[500]
                      : colors.warning[500]
                }
              />
            </View>
            <View className="flex-1">
              <Typography variant="label" className="text-xs">
                Resultado Mensual Simulado
              </Typography>
              <Typography
                variant="caption"
                className={`text-xs font-bold ${
                  projectedSavings < 0
                    ? "text-danger-500"
                    : savingsRatePct >= 20
                      ? "text-success-500"
                      : "text-warning-500"
                }`}
              >
                {projectedSavings < 0
                  ? "Déficit proyectado (Gastos superan ingresos)"
                  : savingsRatePct >= 20
                    ? `Escenario Saludable (${savingsRatePct}% de ahorro)`
                    : `Presupuesto Ajustado (${savingsRatePct}% libre)`}
              </Typography>
            </View>
          </View>

          {/* Resumen Vertical (Uno debajo del otro para que los importes grandes nunca se escapen) */}
          <View className="gap-2">
            {/* Ingreso */}
            <View className="bg-success-500/10 border border-success-500/20 p-3 rounded-2xl">
              <Typography variant="caption" muted className="text-[11px]">
                Ingreso mensual estimado
              </Typography>
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-lg font-bold text-success-500 mt-0.5"
              >
                + {formatCurrency(simulatedIncome, currency)}
              </Typography>
            </View>

            {/* Egresos */}
            <View className="bg-danger-500/10 border border-danger-500/20 p-3 rounded-2xl">
              <Typography variant="caption" muted className="text-[11px]">
                Total gastos fijos y presupuestos
              </Typography>
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-lg font-bold text-danger-500 mt-0.5"
              >
                - {formatCurrency(totalSimulatedOutflow, currency)}
              </Typography>
            </View>

            {/* Margen Libre / Ahorro */}
            <View className="bg-surface-900 border border-surface-600/80 p-3 rounded-2xl">
              <Typography variant="caption" muted className="text-[11px]">
                Margen Libre / Capacidad de Ahorro
              </Typography>
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className={`text-xl font-bold mt-0.5 ${
                  projectedSavings >= 0 ? "text-success-500" : "text-danger-500"
                }`}
              >
                {formatCurrency(projectedSavings, currency)}
              </Typography>
            </View>
          </View>

          {pieSlices.length > 0 && (
            <View className="pt-1 items-center overflow-hidden">
              <PieChart
                data={pieSlices}
                size={195}
                centerTitle="Distribución"
                centerSubtitle={formatCurrency(simulatedIncome, currency)}
              />
            </View>
          )}
        </Card>

        {/* ── Tarjeta 2: Ingreso y Plantillas Rápidas (50/30/20) ── */}
        <Card className="p-4 mb-4 gap-3">
          <Typography variant="h3">1. Ingreso y Estrategia</Typography>

          <View className="gap-2">
            <Typography variant="caption" muted>
              Ingreso mensual disponible ({currency})
            </Typography>
            <TextInput
              value={incomeInput}
              onChangeText={setIncomeInput}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.text.muted}
              style={{
                minWidth: 0,
                width: "100%",
                fontFamily: "Inter_700Bold",
              }}
              className="bg-surface-900 px-3.5 py-2.5 rounded-2xl border border-surface-600 text-text-primary text-lg font-bold"
            />
            <View className="flex-row gap-2">
              <Pressable
                onPress={() =>
                  setIncomeInput(String(Math.round(simulatedIncome * 0.9)))
                }
                className="flex-1 py-2 rounded-xl bg-surface-700 items-center active:opacity-80"
              >
                <Typography className="text-xs font-bold text-text-primary">
                  -10%
                </Typography>
              </Pressable>
              <Pressable
                onPress={() => setCustomIncomeInput(null)}
                className="flex-1 py-2 rounded-xl bg-surface-700 items-center active:opacity-80"
              >
                <Typography className="text-xs font-bold text-text-primary">
                  Base real
                </Typography>
              </Pressable>
              <Pressable
                onPress={() =>
                  setIncomeInput(String(Math.round(simulatedIncome * 1.1)))
                }
                className="flex-1 py-2 rounded-xl bg-surface-700 items-center active:opacity-80"
              >
                <Typography className="text-xs font-bold text-text-primary">
                  +10%
                </Typography>
              </Pressable>
            </View>
          </View>

          {/* Reglas predefinidas */}
          <View className="gap-1.5 pt-1">
            <Typography variant="caption" muted>
              Plantillas de distribución automática
            </Typography>
            <View className="flex-row gap-2">
              {[
                {
                  id: "real" as const,
                  title: "Mis Datos",
                  sub: "Actual",
                  icon: "database-check-outline",
                },
                {
                  id: "50-30-20" as const,
                  title: "50/30/20",
                  sub: "20% Ahorro",
                  icon: "chart-donut-variant",
                },
                {
                  id: "60-10-30" as const,
                  title: "Ahorro 30%",
                  sub: "Intensivo",
                  icon: "rocket-launch-outline",
                },
              ].map((preset) => {
                const isSel = activePreset === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => handleApplyPreset(preset.id)}
                    style={{ minWidth: 0 }}
                    className={`flex-1 p-2.5 rounded-2xl border items-center gap-1 ${
                      isSel
                        ? "bg-primary-600/15 border-primary-600"
                        : "bg-surface-900 border-surface-600/60 active:opacity-80"
                    }`}
                  >
                    <MaterialCommunityIcons
                      name={
                        preset.icon as keyof typeof MaterialCommunityIcons.glyphMap
                      }
                      size={18}
                      color={
                        isSel ? colors.primary[600] : colors.text.secondary
                      }
                    />
                    <Typography
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      className={`text-xs font-bold text-center ${
                        isSel ? "text-primary-600" : "text-text-primary"
                      }`}
                    >
                      {preset.title}
                    </Typography>
                    <Typography
                      variant="caption"
                      muted
                      numberOfLines={1}
                      className="text-[10px] text-center"
                    >
                      {preset.sub}
                    </Typography>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </Card>

        {/* ── Tarjeta 3: ¿Qué pasa si...? (Gastos Fijos + Nuevo Compromiso) ── */}
        <Card className="p-4 mb-4 gap-3">
          <Typography variant="h3">
            2. Compromisos Fijos y &ldquo;¿Qué pasa si...?&rdquo;
          </Typography>

          <Pressable
            onPress={() => setIncludeFixedCommitments(!includeFixedCommitments)}
            className="bg-surface-900 p-3 rounded-2xl border border-surface-600/60 gap-2"
          >
            <View className="flex-row items-center gap-2.5">
              <MaterialCommunityIcons
                name={
                  includeFixedCommitments
                    ? "checkbox-marked-circle"
                    : "checkbox-blank-circle-outline"
                }
                size={20}
                color={
                  includeFixedCommitments
                    ? colors.primary[600]
                    : colors.text.muted
                }
              />
              <View className="flex-1">
                <Typography className="text-xs font-bold text-text-primary">
                  Incluir gastos automáticos y cuotas actuales
                </Typography>
                <Typography variant="caption" muted className="text-[11px]">
                  Suscripciones, servicios y cuotas activas del mes
                </Typography>
              </View>
            </View>
            <View className="bg-warning-500/10 border border-warning-500/20 px-3 py-1.5 rounded-xl">
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-sm font-bold text-warning-500"
              >
                Comprometido actual:{" "}
                {formatCurrency(fixedMonthlyCommitments, currency)}
              </Typography>
            </View>
          </Pressable>

          {/* Simulador de nueva compra en cuotas o nuevo gasto mensual */}
          <View className="bg-surface-900 p-3 rounded-2xl border border-surface-600/60 gap-2">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2 flex-1 mr-2">
                <MaterialCommunityIcons
                  name="lightning-bolt-outline"
                  size={17}
                  color={colors.primary[600]}
                />
                <Typography
                  numberOfLines={1}
                  className="text-xs font-bold text-text-primary flex-1"
                >
                  Simular nuevo gasto fijo o cuota mensual
                </Typography>
              </View>
              {extraExpenseAmount > 0 && (
                <Pressable onPress={() => setExtraSimulatedExpense("0")}>
                  <Typography className="text-xs font-semibold text-primary-600">
                    Limpiar
                  </Typography>
                </Pressable>
              )}
            </View>
            <Typography variant="caption" muted className="text-[11px]">
              Prueba cómo impactaría sumar una nueva cuota o suscripción a tu
              mes:
            </Typography>
            <TextInput
              value={extraSimulatedExpense}
              onChangeText={(txt) =>
                setExtraSimulatedExpense(formatMoneyInput(txt))
              }
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.text.muted}
              style={{ minWidth: 0, width: "100%" }}
              className="bg-surface-800 px-3 py-2 rounded-xl border border-surface-600 text-text-primary text-sm font-bold"
            />
          </View>
        </Card>

        {/* ── Tarjeta 4: Ajuste Interactivo por Categoría ── */}
        <Card className="p-4 mb-4 gap-3">
          <View className="gap-2">
            <View>
              <Typography variant="h3">3. Presupuestos por Rubro</Typography>
              <Typography variant="caption" muted className="text-xs">
                Ajusta cuánto planeas destinar a cada categoría
              </Typography>
            </View>
            <View className="bg-primary-600/10 border border-primary-600/25 px-3 py-2 rounded-2xl">
              <Typography variant="caption" muted className="text-[11px]">
                Total asignado en rubros
              </Typography>
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-base font-bold text-primary-600"
              >
                {formatCurrency(totalCategoryBudgets, currency)}
              </Typography>
            </View>
          </View>

          <View className="gap-2.5">
            {expenseCategories.map((cat) => {
              const simVal = simulatedCategories[cat.id] ?? 0;
              const realBudget = budgets.find((b) => b.categoryId === cat.id);
              const realSpent = realBudget?.spentAmount ?? 0;
              const pctOfIncome =
                simulatedIncome > 0
                  ? Math.round((simVal / simulatedIncome) * 100)
                  : 0;

              return (
                <View
                  key={cat.id}
                  className="bg-surface-900 p-3 rounded-2xl border border-surface-600/60 gap-2"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2.5 flex-1 mr-2">
                      <View
                        className="w-8 h-8 rounded-xl items-center justify-center shrink-0"
                        style={{ backgroundColor: `${cat.color}22` }}
                      >
                        <MaterialCommunityIcons
                          name={
                            (cat.icon as keyof typeof MaterialCommunityIcons.glyphMap) ||
                            "tag-outline"
                          }
                          size={16}
                          color={cat.color}
                        />
                      </View>
                      <Typography
                        className="text-xs font-bold text-text-primary flex-1"
                        numberOfLines={1}
                      >
                        {cat.name}
                      </Typography>
                    </View>

                    <View className="px-2 py-0.5 rounded-full bg-surface-800 border border-surface-600 shrink-0">
                      <Typography className="text-[10px] font-bold text-text-secondary">
                        {pctOfIncome}% ing.
                      </Typography>
                    </View>
                  </View>

                  <Typography
                    variant="caption"
                    muted
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    className="text-[11px]"
                  >
                    {realBudget
                      ? `Actual: ${formatCurrency(realBudget.amount, currency)} • Gastado: ${formatCurrency(realSpent, currency)}`
                      : "Sin presupuesto actual configurado"}
                  </Typography>

                  <View className="flex-row items-center gap-2">
                    <Pressable
                      onPress={() => adjustCategoryAmount(cat.id, -stepUnit)}
                      className="w-9 h-9 rounded-xl bg-surface-800 border border-surface-600 items-center justify-center shrink-0 active:opacity-75"
                    >
                      <MaterialCommunityIcons
                        name="minus"
                        size={16}
                        color={colors.text.primary}
                      />
                    </Pressable>

                    <TextInput
                      value={numberToMoneyInput(simVal)}
                      onChangeText={(txt) =>
                        setCategoryDirectAmount(cat.id, txt)
                      }
                      keyboardType="numeric"
                      style={{ minWidth: 0 }}
                      className="flex-1 bg-surface-800 px-2.5 py-1.5 rounded-xl border border-surface-600 text-center text-sm font-bold text-text-primary"
                    />

                    <Pressable
                      onPress={() => adjustCategoryAmount(cat.id, stepUnit)}
                      className="w-9 h-9 rounded-xl bg-primary-600/15 border border-primary-600/40 items-center justify-center shrink-0 active:opacity-75"
                    >
                      <MaterialCommunityIcons
                        name="plus"
                        size={16}
                        color={colors.primary[600]}
                      />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>

          {appliedSuccess && (
            <View className="bg-success-500/15 border border-success-500/40 p-3 rounded-2xl flex-row items-center gap-2">
              <MaterialCommunityIcons
                name="check-circle"
                size={18}
                color={colors.success[500]}
              />
              <Typography className="text-xs font-semibold text-success-500 flex-1">
                ¡Presupuestos simulados aplicados con éxito a tu cuenta!
              </Typography>
            </View>
          )}

          <View className="pt-1">
            <Button
              title="Aplicar a mis Presupuestos Reales"
              onPress={handleApplyToRealBudgets}
              loading={setBudgetMutation.isPending}
              disabled={totalCategoryBudgets <= 0}
            />
          </View>
        </Card>

        {/* ── Tarjeta 5: Proyección de Metas de Ahorro con este Presupuesto ── */}
        <Card className="p-4 gap-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2 flex-1 mr-2">
              <MaterialCommunityIcons
                name="piggy-bank-outline"
                size={20}
                color={colors.primary[600]}
              />
              <Typography variant="h3" numberOfLines={1} className="flex-1">
                Impacto en tus Metas
              </Typography>
            </View>
            <Pressable onPress={() => router.navigate("/goals" as any)}>
              <Typography className="text-xs font-semibold text-primary-600">
                Ver metas →
              </Typography>
            </Pressable>
          </View>

          {activeGoals.length === 0 ? (
            <Typography variant="caption" muted>
              No tienes metas activas en {currency}. Abre el Sidebar deslizando
              a la derecha para crear una meta de ahorro.
            </Typography>
          ) : projectedSavings <= 0 ? (
            <View className="bg-warning-500/10 border border-warning-500/30 p-3 rounded-2xl">
              <Typography className="text-xs text-warning-500 font-medium">
                Con la configuración actual no queda margen de ahorro mensual
                positivo para aportar a tus metas. Reduce algún presupuesto para
                liberar fondos.
              </Typography>
            </View>
          ) : (
            <View className="gap-2">
              <Typography variant="caption" muted className="text-xs">
                Destinando tu ahorro proyectado de{" "}
                <Typography className="font-bold text-success-500 text-xs">
                  {formatCurrency(projectedSavings, currency)}/mes
                </Typography>
                :
              </Typography>
              {activeGoals.map((goal) => {
                const remaining = Math.max(
                  0,
                  goal.targetAmount - goal.currentAmount,
                );
                const monthsNeeded =
                  remaining <= 0
                    ? 0
                    : Math.ceil(remaining / projectedSavings);
                return (
                  <View
                    key={goal.id}
                    className="bg-surface-900 p-3 rounded-2xl border border-surface-600/60 gap-1.5"
                  >
                    <View className="flex-row items-center justify-between">
                      <Typography
                        numberOfLines={1}
                        className="text-xs font-bold text-text-primary flex-1 mr-2"
                      >
                        {goal.name}
                      </Typography>
                      <View className="px-2.5 py-0.5 rounded-xl bg-primary-600/15 shrink-0">
                        <Typography className="text-xs font-bold text-primary-600">
                          {monthsNeeded === 0
                            ? "¡Completada!"
                            : `~${monthsNeeded} ${monthsNeeded === 1 ? "mes" : "meses"}`}
                        </Typography>
                      </View>
                    </View>
                    <Typography
                      variant="caption"
                      muted
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      className="text-[11px]"
                    >
                      Faltan {formatCurrency(remaining, currency)}
                    </Typography>
                  </View>
                );
              })}
            </View>
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
