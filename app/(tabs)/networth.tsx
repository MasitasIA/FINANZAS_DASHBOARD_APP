import React, { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  LoadingState,
  Typography,
} from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";
import { useAccounts } from "@/hooks/useAccounts";
import { useGoals } from "@/hooks/useGoals";
import { useMonthlyReport } from "@/hooks/useReports";
import { useExchangeRates } from "@/hooks/useExchangeRates";
import {
  useNetWorthItems,
  useNetWorthSnapshots,
  useCreateNetWorthItem,
  useUpdateNetWorthItem,
  useDeleteNetWorthItem,
  useSaveNetWorthSnapshot,
} from "@/hooks/useNetWorth";
import {
  useUserSettings,
  useUpdateUserSettings,
} from "@/hooks/useRecurringExpenses";
import {
  computeCurrencyMetrics,
  convertCentsBetweenCurrencies,
} from "@/utils/financial-metrics";
import { getArsPerUnit } from "@/utils/exchange";
import {
  formatMoneyInput,
  formatMoneyPrivacy,
  getLocalDateString,
  numberToMoneyInput,
  parseMoneyInput,
} from "@/utils/formatters";
import { fromCents } from "@/utils/money";
import type { Currency, NetWorthItem, NetWorthItemKind } from "@/types";

const CURRENCIES: Currency[] = ["ARS", "USD", "EUR"];

const KIND_TABS: { id: NetWorthItemKind; label: string; icon: any }[] = [
  { id: "investment", label: "Inversiones", icon: "chart-line" },
  { id: "asset", label: "Activos", icon: "home-city-outline" },
  { id: "liability", label: "Pasivos", icon: "bank-minus" },
];

const LABOR_INCOME_CATS = new Set(["cat-salary", "cat-freelance", "cat-pension"]);
const YIELD_INCOME_CATS = new Set(["cat-investment", "cat-yield"]);

export default function NetWorthScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const toggleSidebar = useThemeStore((s) => s.toggleSidebar);
  const privacyMode = useThemeStore((s) => s.privacyMode);

  const { data: settingsRes } = useUserSettings();
  const updateSettings = useUpdateUserSettings();
  const baseCurrency: Currency = settingsRes?.baseCurrency ?? "ARS";

  const { data: accountsRes, isLoading: loadingAcc } = useAccounts();
  const { data: goalsRes } = useGoals();
  const {
    data: itemsRes,
    isLoading: loadingItems,
    error: itemsError,
    refetch: refetchItems,
  } = useNetWorthItems();
  const { data: snapshotsRes } = useNetWorthSnapshots(baseCurrency);
  const { data: monthlyReportRes } = useMonthlyReport();
  const { rates } = useExchangeRates();

  const createItem = useCreateNetWorthItem();
  const updateItem = useUpdateNetWorthItem();
  const deleteItem = useDeleteNetWorthItem();
  const saveSnapshot = useSaveNetWorthSnapshot();

  const [activeKind, setActiveKind] = useState<NetWorthItemKind>("investment");
  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<NetWorthItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<NetWorthItem | null>(null);

  // Form state
  const [formKind, setFormKind] = useState<NetWorthItemKind>("investment");
  const [formName, setFormName] = useState("");
  const [formTicker, setFormTicker] = useState("");
  const [formQuantity, setFormQuantity] = useState("");
  const [formAvgCost, setFormAvgCost] = useState("");
  const [formCurrentValue, setFormCurrentValue] = useState("");
  const [formCurrency, setFormCurrency] = useState<Currency>("USD");
  const [formNotes, setFormNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const accounts = useMemo(() => accountsRes?.data ?? [], [accountsRes]);
  const goals = useMemo(() => goalsRes?.data ?? [], [goalsRes]);
  const items = useMemo(() => itemsRes?.data ?? [], [itemsRes]);
  const snapshots = useMemo(() => snapshotsRes?.data ?? [], [snapshotsRes]);

  const arsPerUnit = useMemo<Record<Currency, number>>(
    () => ({
      ARS: 1,
      USD: getArsPerUnit("USD", rates, "bolsa", null, null),
      EUR: getArsPerUnit("EUR", rates, "bolsa", null, null),
    }),
    [rates],
  );

  // Consolidar patrimonio en `baseCurrency` (cuentas + metas + activos/inversiones - pasivos)
  const consolidated = useMemo(() => {
    let liquidAndGoalsAssetsCents = 0;
    let accountsLiabilitiesCents = 0;

    for (const curr of CURRENCIES) {
      const m = computeCurrencyMetrics(curr, accounts, goals, []);
      const posCents = m.realCashCents + m.reservedGoalsCents + m.creditCardPositiveCents;
      const negCents = m.immediateDebtCents;
      liquidAndGoalsAssetsCents += convertCentsBetweenCurrencies(
        posCents,
        curr,
        baseCurrency,
        arsPerUnit,
      );
      accountsLiabilitiesCents += convertCentsBetweenCurrencies(
        negCents,
        curr,
        baseCurrency,
        arsPerUnit,
      );
    }

    let investmentsCents = 0;
    let investmentsCostCents = 0;
    let extraAssetsCents = 0;
    let extraLiabilitiesCents = 0;

    for (const it of items) {
      const valInBase = convertCentsBetweenCurrencies(
        it.currentValueCents,
        it.currency,
        baseCurrency,
        arsPerUnit,
      );
      if (it.kind === "investment") {
        investmentsCents += valInBase;
        if (it.avgCostCents != null && it.quantity != null && it.quantity > 0) {
          const costTotalCents = Math.round(it.avgCostCents * it.quantity);
          investmentsCostCents += convertCentsBetweenCurrencies(
            costTotalCents,
            it.currency,
            baseCurrency,
            arsPerUnit,
          );
        }
      } else if (it.kind === "asset") {
        extraAssetsCents += valInBase;
      } else {
        extraLiabilitiesCents += valInBase;
      }
    }

    const totalAssetsCents =
      liquidAndGoalsAssetsCents + investmentsCents + extraAssetsCents;
    const totalLiabilitiesCents =
      accountsLiabilitiesCents + extraLiabilitiesCents;
    const netWorthCents = totalAssetsCents - totalLiabilitiesCents;
    const unrealizedPnlCents =
      investmentsCostCents > 0 ? investmentsCents - investmentsCostCents : 0;
    const roiPercent =
      investmentsCostCents > 0
        ? Math.round((unrealizedPnlCents / investmentsCostCents) * 1000) / 10
        : null;

    return {
      totalAssets: fromCents(totalAssetsCents),
      totalLiabilities: fromCents(totalLiabilitiesCents),
      netWorth: fromCents(netWorthCents),
      liquidAndGoals: fromCents(liquidAndGoalsAssetsCents),
      investments: fromCents(investmentsCents),
      extraAssets: fromCents(extraAssetsCents),
      unrealizedPnl: fromCents(unrealizedPnlCents),
      roiPercent,
    };
  }, [accounts, goals, items, baseCurrency, arsPerUnit]);

  // Separación de ingresos del mes: Laborales vs Rendimientos vs Otros/Patrimoniales
  const incomeBreakdown = useMemo(() => {
    const incCats = monthlyReportRes?.data?.byIncomeCategory ?? [];
    let labor = 0;
    let yields = 0;
    let other = 0;
    for (const c of incCats) {
      if (LABOR_INCOME_CATS.has(c.categoryId)) labor += c.total;
      else if (YIELD_INCOME_CATS.has(c.categoryId)) yields += c.total;
      else other += c.total;
    }
    return { labor, yields, other, total: labor + yields + other };
  }, [monthlyReportRes]);

  const fmt = (val: number, curr: Currency = baseCurrency) =>
    formatMoneyPrivacy(val, curr, privacyMode);

  const openCreateModal = (kind: NetWorthItemKind) => {
    setEditingItem(null);
    setFormKind(kind);
    setFormName("");
    setFormTicker("");
    setFormQuantity("");
    setFormAvgCost("");
    setFormCurrentValue("");
    setFormCurrency(kind === "investment" ? "USD" : baseCurrency);
    setFormNotes("");
    setFormError(null);
    setModalVisible(true);
  };

  const openEditModal = (item: NetWorthItem) => {
    setEditingItem(item);
    setFormKind(item.kind);
    setFormName(item.name);
    setFormTicker(item.ticker || "");
    setFormQuantity(item.quantity != null ? String(item.quantity) : "");
    setFormAvgCost(item.avgCost != null ? numberToMoneyInput(item.avgCost) : "");
    setFormCurrentValue(numberToMoneyInput(item.currentValue));
    setFormCurrency(item.currency);
    setFormNotes(item.notes || "");
    setFormError(null);
    setModalVisible(true);
  };

  const handleSaveItem = async () => {
    setFormError(null);
    const cleanName = formName.trim();
    if (!cleanName) {
      setFormError("Ingresa un nombre.");
      return;
    }
    const parsedVal = parseMoneyInput(formCurrentValue);
    if (!Number.isFinite(parsedVal) || parsedVal < 0) {
      setFormError("Ingresa un valor actual válido.");
      return;
    }
    const qty = formQuantity.trim()
      ? Number(formQuantity.replace(",", "."))
      : null;
    const avgCost = formAvgCost.trim() ? parseMoneyInput(formAvgCost) : null;

    const payload = {
      kind: formKind,
      name: cleanName,
      ticker: formKind === "investment" && formTicker.trim() ? formTicker.trim().toUpperCase() : null,
      quantity: formKind === "investment" && qty != null && Number.isFinite(qty) ? qty : null,
      avgCost: formKind === "investment" && avgCost != null && Number.isFinite(avgCost) ? avgCost : null,
      currentValue: parsedVal,
      currency: formCurrency,
      notes: formNotes.trim() || null,
    };

    try {
      if (editingItem) {
        await updateItem.mutateAsync({ id: editingItem.id, data: payload });
      } else {
        await createItem.mutateAsync(payload);
      }
      setModalVisible(false);
    } catch (err: any) {
      setFormError(err?.message || "No se pudo guardar el elemento.");
    }
  };

  const handleSaveDailySnapshot = () => {
    saveSnapshot.mutate({
      snapshotDate: getLocalDateString(),
      baseCurrency,
      totalAssets: consolidated.totalAssets,
      totalLiabilities: consolidated.totalLiabilities,
      netWorth: consolidated.netWorth,
      usdRate: arsPerUnit.USD,
      eurRate: arsPerUnit.EUR,
    });
  };

  const filteredItems = items.filter((i) => i.kind === activeKind);

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
      {/* Header */}
      <View className="flex-row items-center justify-between px-4 pt-6 pb-3 gap-2">
        <View className="flex-row items-center gap-3 flex-1 min-w-0">
          <Pressable
            onPress={toggleSidebar}
            accessibilityRole="button"
            accessibilityLabel="Abrir menú lateral"
            className="w-10 h-10 rounded-2xl bg-surface-800 border border-surface-600/80 items-center justify-center shrink-0 active:opacity-80"
          >
            <MaterialCommunityIcons
              name="menu"
              size={22}
              color={colors.text.primary}
            />
          </Pressable>
          <View className="flex-1 min-w-0">
            <Typography variant="h1" numberOfLines={1}>
              Patrimonio
            </Typography>
            <Typography variant="caption" muted numberOfLines={1}>
              Activos, inversiones y pasivos
            </Typography>
          </View>
        </View>
        <View className="shrink-0">
          <Button
            title="Agregar"
            size="sm"
            onPress={() => openCreateModal(activeKind)}
          />
        </View>
      </View>

      {loadingAcc && loadingItems ? (
        <LoadingState message="Calculando patrimonio consolidado..." />
      ) : (
        <ScrollView
          contentContainerClassName="px-4 pb-10 gap-4"
          showsVerticalScrollIndicator={false}
        >
          {itemsError && (
            <Card className="p-3.5 bg-warning-500/10 border border-warning-500/30 flex-row items-center justify-between gap-3">
              <View className="flex-1 min-w-0">
                <Typography className="text-xs font-bold text-warning-500">
                  No se pudieron sincronizar activos/inversiones
                </Typography>
                <Typography variant="caption" muted className="text-[11px]">
                  Mostrando cuentas y metas. Verifica tu conexión o despliega el Worker actualizado.
                </Typography>
              </View>
              <Button
                title="Reintentar"
                size="sm"
                variant="secondary"
                onPress={() => refetchItems()}
              />
            </Card>
          )}
          {/* Selector de moneda base */}
          <View className="flex-row items-center justify-between">
            <Typography variant="label">Moneda base consolidada</Typography>
            <View className="flex-row gap-1.5">
              {CURRENCIES.map((c) => {
                const selected = baseCurrency === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => updateSettings.mutate({ baseCurrency: c })}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    className={`px-3 py-1.5 rounded-xl border ${
                      selected
                        ? "bg-primary-600 border-primary-600"
                        : "bg-surface-800 border-surface-600"
                    }`}
                  >
                    <Typography
                      className={`text-xs font-bold ${
                        selected ? "text-white" : "text-text-primary"
                      }`}
                    >
                      {c}
                    </Typography>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Tarjeta principal de Patrimonio Consolidado */}
          <Card className="gap-3.5">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 min-w-0">
                <Typography variant="caption" muted numberOfLines={1}>
                  Patrimonio consolidado ({baseCurrency})
                </Typography>
                <Typography
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  className={`text-2xl font-bold mt-0.5 ${
                    consolidated.netWorth >= 0
                      ? "text-text-primary"
                      : "text-danger-500"
                  }`}
                >
                  {fmt(consolidated.netWorth)}
                </Typography>
              </View>
              <Pressable
                onPress={handleSaveDailySnapshot}
                disabled={saveSnapshot.isPending}
                accessibilityRole="button"
                accessibilityLabel="Guardar foto histórica de patrimonio"
                className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-xl bg-primary-600/15 shrink-0"
              >
                <MaterialCommunityIcons
                  name="camera-outline"
                  size={14}
                  color={colors.primary[500]}
                />
                <Typography className="text-[11px] font-bold text-primary-500">
                  {saveSnapshot.isPending ? "Guardando..." : "Registrar hoy"}
                </Typography>
              </Pressable>
            </View>

            <View className="flex-row gap-2.5">
              <View className="flex-1 bg-surface-700/60 p-3 rounded-xl">
                <Typography variant="caption" muted className="text-[11px]">
                  Activos totales
                </Typography>
                <Typography className="text-base font-bold text-success-500">
                  {fmt(consolidated.totalAssets)}
                </Typography>
                <Typography variant="caption" muted className="text-[10px]">
                  Cuentas/Metas: {fmt(consolidated.liquidAndGoals)}
                </Typography>
              </View>
              <View className="flex-1 bg-surface-700/60 p-3 rounded-xl">
                <Typography variant="caption" muted className="text-[11px]">
                  Pasivos totales
                </Typography>
                <Typography className="text-base font-bold text-danger-500">
                  {fmt(consolidated.totalLiabilities)}
                </Typography>
                <Typography variant="caption" muted className="text-[10px]">
                  Inversiones: {fmt(consolidated.investments)}
                </Typography>
              </View>
            </View>

            {consolidated.roiPercent !== null && (
              <View className="flex-row items-center justify-between bg-surface-700/40 px-3 py-2 rounded-xl">
                <Typography variant="caption" muted>
                  Rendimiento no realizado de inversiones
                </Typography>
                <Typography
                  className={`text-xs font-bold ${
                    consolidated.unrealizedPnl >= 0
                      ? "text-success-500"
                      : "text-danger-500"
                  }`}
                >
                  {consolidated.unrealizedPnl >= 0 ? "+" : ""}
                  {fmt(consolidated.unrealizedPnl)} (
                  {consolidated.roiPercent >= 0 ? "+" : ""}
                  {consolidated.roiPercent}%)
                </Typography>
              </View>
            )}
          </Card>

          {/* Separación de fuentes de ingresos del mes */}
          {incomeBreakdown.total > 0 && (
            <Card className="gap-2.5">
              <Typography variant="h3">
                Fuentes de ingresos del mes
              </Typography>
              <View className="flex-row gap-2">
                <View className="flex-1 bg-surface-700/50 p-2.5 rounded-xl">
                  <Typography variant="caption" muted className="text-[10px]">
                    Laborales
                  </Typography>
                  <Typography className="text-xs font-bold text-success-500 mt-0.5">
                    {fmt(incomeBreakdown.labor, "ARS")}
                  </Typography>
                </View>
                <View className="flex-1 bg-surface-700/50 p-2.5 rounded-xl">
                  <Typography variant="caption" muted className="text-[10px]">
                    Rendimientos
                  </Typography>
                  <Typography className="text-xs font-bold text-primary-500 mt-0.5">
                    {fmt(incomeBreakdown.yields, "ARS")}
                  </Typography>
                </View>
                <View className="flex-1 bg-surface-700/50 p-2.5 rounded-xl">
                  <Typography variant="caption" muted className="text-[10px]">
                    Otros / Pat.
                  </Typography>
                  <Typography className="text-xs font-bold text-text-primary mt-0.5">
                    {fmt(incomeBreakdown.other, "ARS")}
                  </Typography>
                </View>
              </View>
            </Card>
          )}

          {/* Evolución histórica (Snapshots) */}
          {snapshots.length > 0 && (
            <Card className="gap-2.5">
              <Typography variant="h3">
                Evolución histórica ({baseCurrency})
              </Typography>
              <View className="gap-2">
                {snapshots.slice(-6).reverse().map((snap) => (
                  <View
                    key={snap.id}
                    className="flex-row items-center justify-between py-1.5 border-b border-surface-600/30 last:border-b-0"
                  >
                    <View>
                      <Typography className="text-xs font-semibold text-text-primary">
                        {snap.snapshotDate}
                      </Typography>
                      {snap.usdRate ? (
                        <Typography variant="caption" muted className="text-[10px]">
                          USD ${Math.round(snap.usdRate)}
                        </Typography>
                      ) : null}
                    </View>
                    <Typography
                      className={`text-sm font-bold ${
                        snap.netWorth >= 0
                          ? "text-success-500"
                          : "text-danger-500"
                      }`}
                    >
                      {fmt(snap.netWorth, snap.baseCurrency)}
                    </Typography>
                  </View>
                ))}
              </View>
            </Card>
          )}

          {/* Tabs: Inversiones / Activos / Pasivos */}
          <View className="flex-row gap-2">
            {KIND_TABS.map((tab) => {
              const selected = activeKind === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveKind(tab.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  className={`flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl border ${
                    selected
                      ? "bg-primary-600 border-primary-600"
                      : "bg-surface-800 border-surface-600"
                  }`}
                >
                  <MaterialCommunityIcons
                    name={tab.icon}
                    size={16}
                    color={selected ? "#ffffff" : colors.text.secondary}
                  />
                  <Typography
                    className={`text-xs font-semibold ${
                      selected ? "text-white" : "text-text-primary"
                    }`}
                  >
                    {tab.label}
                  </Typography>
                </Pressable>
              );
            })}
          </View>

          {/* Lista de elementos */}
          {filteredItems.length === 0 ? (
            <EmptyState
              icon="briefcase-outline"
              title={`Sin ${
                activeKind === "investment"
                  ? "inversiones"
                  : activeKind === "asset"
                    ? "activos"
                    : "pasivos"
              } registrados`}
              description="Registra tus activos, inversiones o deudas para seguir tu patrimonio real consolidado."
              actionLabel="Agregar registro"
              onAction={() => openCreateModal(activeKind)}
            />
          ) : (
            <View className="gap-2.5">
              {filteredItems.map((item) => {
                const costTotal =
                  item.avgCost != null && item.quantity != null
                    ? item.avgCost * item.quantity
                    : null;
                const pnl =
                  costTotal != null && costTotal > 0
                    ? item.currentValue - costTotal
                    : null;
                const roi =
                  pnl != null && costTotal
                    ? Math.round((pnl / costTotal) * 1000) / 10
                    : null;

                return (
                  <Pressable
                    key={item.id}
                    onPress={() => openEditModal(item)}
                    className="active:opacity-80"
                  >
                    <Card className="flex-row items-center justify-between gap-3">
                      <View className="flex-1 min-w-0">
                        <View className="flex-row items-center gap-2">
                          <Typography variant="h3" numberOfLines={1}>
                            {item.name}
                          </Typography>
                          {item.ticker ? (
                            <View className="px-2 py-0.5 rounded-md bg-primary-600/15">
                              <Typography className="text-[10px] font-bold text-primary-500">
                                {item.ticker}
                              </Typography>
                            </View>
                          ) : null}
                        </View>
                        <Typography variant="caption" muted numberOfLines={1}>
                          {item.quantity != null
                            ? `${item.quantity} un.`
                            : item.currency}
                          {roi !== null
                            ? ` • ROI ${roi >= 0 ? "+" : ""}${roi}%`
                            : ""}
                        </Typography>
                      </View>
                      <View className="items-end">
                        <Typography
                          className={`font-bold ${
                            item.kind === "liability"
                              ? "text-danger-500"
                              : "text-text-primary"
                          }`}
                        >
                          {fmt(item.currentValue, item.currency)}
                        </Typography>
                        <Pressable
                          onPress={() => setDeletingItem(item)}
                          hitSlop={8}
                          accessibilityLabel={`Eliminar ${item.name}`}
                        >
                          <Typography className="text-[11px] text-danger-500 mt-0.5">
                            Eliminar
                          </Typography>
                        </Pressable>
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      {/* Modal Crear / Editar */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1 justify-end bg-black/60"
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setModalVisible(false)}
          />
          <View
            className="bg-surface-900 rounded-t-3xl border-t border-surface-600 max-h-[88%]"
            style={{ paddingBottom: Math.max(insets.bottom, 16) }}
          >
            <View className="flex-row items-center justify-between px-5 pt-5 pb-3 border-b border-surface-600/60">
              <Typography variant="h2">
                {editingItem ? "Editar registro" : "Nuevo registro patrimonial"}
              </Typography>
              <Pressable
                onPress={() => setModalVisible(false)}
                className="w-9 h-9 rounded-full bg-surface-700 items-center justify-center"
              >
                <MaterialCommunityIcons
                  name="close"
                  size={20}
                  color={colors.text.primary}
                />
              </Pressable>
            </View>

            <ScrollView
              contentContainerClassName="px-5 py-4 gap-3.5"
              keyboardShouldPersistTaps="handled"
            >
              <View className="flex-row gap-2">
                {KIND_TABS.map((t) => (
                  <Pressable
                    key={t.id}
                    onPress={() => setFormKind(t.id)}
                    className={`flex-1 py-2 rounded-xl border items-center ${
                      formKind === t.id
                        ? "bg-primary-600 border-primary-600"
                        : "bg-surface-800 border-surface-600"
                    }`}
                  >
                    <Typography
                      className={`text-xs font-bold ${
                        formKind === t.id ? "text-white" : "text-text-primary"
                      }`}
                    >
                      {t.label}
                    </Typography>
                  </Pressable>
                ))}
              </View>

              <View className="gap-1.5">
                <Typography variant="label">Nombre</Typography>
                <TextInput
                  value={formName}
                  onChangeText={setFormName}
                  placeholder="Ej. S&P 500, Departamento, Préstamo"
                  placeholderTextColor={colors.text.muted}
                  className="bg-surface-800 border border-surface-600 rounded-xl px-3.5 py-2.5 text-text-primary"
                />
              </View>

              <View className="flex-row gap-3">
                <View className="flex-1 gap-1.5">
                  <Typography variant="label">Valor actual</Typography>
                  <TextInput
                    value={formCurrentValue}
                    onChangeText={(t) =>
                      setFormCurrentValue(formatMoneyInput(t))
                    }
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={colors.text.muted}
                    className="bg-surface-800 border border-surface-600 rounded-xl px-3.5 py-2.5 text-text-primary font-semibold"
                  />
                </View>
                <View className="gap-1.5">
                  <Typography variant="label">Moneda</Typography>
                  <View className="flex-row gap-1">
                    {CURRENCIES.map((c) => (
                      <Pressable
                        key={c}
                        onPress={() => setFormCurrency(c)}
                        className={`px-2.5 py-2.5 rounded-xl border ${
                          formCurrency === c
                            ? "bg-primary-600 border-primary-600"
                            : "bg-surface-800 border-surface-600"
                        }`}
                      >
                        <Typography
                          className={`text-xs font-bold ${
                            formCurrency === c
                              ? "text-white"
                              : "text-text-primary"
                          }`}
                        >
                          {c}
                        </Typography>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>

              {formKind === "investment" && (
                <View className="flex-row gap-2.5">
                  <View className="flex-1 gap-1.5">
                    <Typography variant="label">Ticker</Typography>
                    <TextInput
                      value={formTicker}
                      onChangeText={setFormTicker}
                      autoCapitalize="characters"
                      placeholder="SPY / BTC"
                      placeholderTextColor={colors.text.muted}
                      className="bg-surface-800 border border-surface-600 rounded-xl px-3 py-2.5 text-text-primary"
                    />
                  </View>
                  <View className="flex-1 gap-1.5">
                    <Typography variant="label">Cantidad</Typography>
                    <TextInput
                      value={formQuantity}
                      onChangeText={setFormQuantity}
                      keyboardType="decimal-pad"
                      placeholder="1"
                      placeholderTextColor={colors.text.muted}
                      className="bg-surface-800 border border-surface-600 rounded-xl px-3 py-2.5 text-text-primary"
                    />
                  </View>
                  <View className="flex-1 gap-1.5">
                    <Typography variant="label">Costo prom.</Typography>
                    <TextInput
                      value={formAvgCost}
                      onChangeText={(t) => setFormAvgCost(formatMoneyInput(t))}
                      keyboardType="decimal-pad"
                      placeholder="Opcional"
                      placeholderTextColor={colors.text.muted}
                      className="bg-surface-800 border border-surface-600 rounded-xl px-3 py-2.5 text-text-primary"
                    />
                  </View>
                </View>
              )}

              {formError && (
                <Typography className="text-xs text-danger-500">
                  {formError}
                </Typography>
              )}

              <Button
                title={
                  createItem.isPending || updateItem.isPending
                    ? "Guardando..."
                    : "Guardar"
                }
                onPress={handleSaveItem}
                disabled={createItem.isPending || updateItem.isPending}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <ConfirmModal
        visible={Boolean(deletingItem)}
        title="Eliminar registro"
        message={`¿Seguro que deseas eliminar "${deletingItem?.name}"?`}
        confirmText="Eliminar"
        confirmVariant="danger"
        onCancel={() => setDeletingItem(null)}
        onConfirm={() => {
          if (deletingItem) {
            deleteItem.mutate(deletingItem.id);
          }
          setDeletingItem(null);
        }}
      />
    </SafeAreaView>
  );
}
