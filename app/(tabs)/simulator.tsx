import React, { useMemo, useState } from "react";
import {
  Modal,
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
  PieChart,
  Typography,
} from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";
import {
  useSimulatorStore,
  type SimulatedExpenseTag,
  type SimulatedItem,
} from "@/store/simulator.store";
import { useRecurringExpenses } from "@/hooks/useRecurringExpenses";
import { useInstallments } from "@/hooks/useInstallments";
import {
  formatCurrency,
  formatMoneyInput,
  numberToMoneyInput,
  parseMoneyInput,
} from "@/utils/formatters";
import type { Currency } from "@/types";

const CURRENCIES: Currency[] = ["ARS", "USD", "EUR"];

const TAG_LABELS: Record<
  SimulatedExpenseTag,
  { label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }
> = {
  fixed: { label: "Fijo / Necesidad", icon: "lock-outline" },
  variable: { label: "Variable / Gusto", icon: "tune-variant" },
  savings: { label: "Ahorro / Meta", icon: "piggy-bank-outline" },
};

export default function BudgetSimulatorScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const toggleSidebar = useThemeStore((s) => s.toggleSidebar);

  const currency = useSimulatorStore((s) => s.currency);
  const setCurrency = useSimulatorStore((s) => s.setCurrency);
  const incomes = useSimulatorStore((s) => s.incomes);
  const expenses = useSimulatorStore((s) => s.expenses);
  const addIncome = useSimulatorStore((s) => s.addIncome);
  const updateIncome = useSimulatorStore((s) => s.updateIncome);
  const toggleIncome = useSimulatorStore((s) => s.toggleIncome);
  const removeIncome = useSimulatorStore((s) => s.removeIncome);
  const addExpense = useSimulatorStore((s) => s.addExpense);
  const updateExpense = useSimulatorStore((s) => s.updateExpense);
  const toggleExpense = useSimulatorStore((s) => s.toggleExpense);
  const removeExpense = useSimulatorStore((s) => s.removeExpense);
  const importItems = useSimulatorStore((s) => s.importItems);
  const resetSimulator = useSimulatorStore((s) => s.resetSimulator);

  // Modal para agregar/editar libremente un ingreso o gasto
  const [modalMode, setModalMode] = useState<"income" | "expense" | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState("");
  const [itemAmountStr, setItemAmountStr] = useState("");
  const [itemTag, setItemTag] = useState<SimulatedExpenseTag>("variable");
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const { data: recurringData } = useRecurringExpenses();
  const { data: installmentsData } = useInstallments("active");

  // Cálculos de simulación en tiempo real
  const totalIncome = useMemo(
    () =>
      incomes
        .filter((i) => i.enabled)
        .reduce((acc, i) => acc + (i.amount || 0), 0),
    [incomes],
  );

  const totalExpenses = useMemo(
    () =>
      expenses
        .filter((e) => e.enabled)
        .reduce((acc, e) => acc + (e.amount || 0), 0),
    [expenses],
  );

  const remainingBalance = totalIncome - totalExpenses;
  const freePct =
    totalIncome > 0 ? Math.round((remainingBalance / totalIncome) * 100) : 0;

  // Datos para gráfico circular de los gastos personalizados activos + margen libre
  const pieSlices = useMemo(() => {
    const activeExp = expenses.filter((e) => e.enabled && e.amount > 0);
    const slices = activeExp.map((e) => ({
      id: e.id,
      label: e.name,
      value: e.amount,
      color: e.color,
    }));

    if (remainingBalance > 0) {
      slices.push({
        id: "sim-free-balance",
        label: "Disponible / Libre",
        value: remainingBalance,
        color: "#17b26a",
      });
    }
    return slices;
  }, [expenses, remainingBalance]);

  const handleOpenAddModal = (mode: "income" | "expense") => {
    setModalMode(mode);
    setEditingItemId(null);
    setItemName("");
    setItemAmountStr("");
    setItemTag("variable");
  };

  const handleOpenEditModal = (
    mode: "income" | "expense",
    item: SimulatedItem,
  ) => {
    setModalMode(mode);
    setEditingItemId(item.id);
    setItemName(item.name);
    setItemAmountStr(numberToMoneyInput(item.amount));
    setItemTag(item.tag ?? "variable");
  };

  const handleSaveItem = () => {
    const cleanName = itemName.trim();
    const parsedAmount = parseMoneyInput(itemAmountStr);
    if (!cleanName || isNaN(parsedAmount) || parsedAmount < 0) return;

    if (modalMode === "income") {
      if (editingItemId) {
        updateIncome(editingItemId, { name: cleanName, amount: parsedAmount });
      } else {
        addIncome(cleanName, parsedAmount);
      }
    } else if (modalMode === "expense") {
      if (editingItemId) {
        updateExpense(editingItemId, {
          name: cleanName,
          amount: parsedAmount,
          tag: itemTag,
        });
      } else {
        addExpense(cleanName, parsedAmount, itemTag);
      }
    }

    setModalMode(null);
  };

  const stepUnit = currency === "ARS" ? 10000 : 25;

  const handleImportRealCommitments = () => {
    const recList = (recurringData?.data ?? []).filter(
      (r) => r.isActive && r.currency === currency,
    );
    const incToImport = recList
      .filter((r) => r.type === "income")
      .map((r) => ({ name: r.name, amount: Math.round(r.amount) }));

    const expToImport: {
      name: string;
      amount: number;
      tag: SimulatedExpenseTag;
    }[] = recList
      .filter((r) => r.type === "expense")
      .map((r) => ({
        name: r.name,
        amount: Math.round(r.amount),
        tag: "fixed",
      }));

    if (currency === "ARS") {
      (installmentsData?.data ?? []).forEach((inst) => {
        expToImport.push({
          name: `Cuota: ${inst.description}`,
          amount: Math.round(inst.installmentAmount),
          tag: "fixed",
        });
      });
    }

    importItems(incToImport, expToImport);
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 pb-10"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header Compacto ── */}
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
                Simulador Libre
              </Typography>
            </View>

            <View className="flex-row bg-surface-800 p-1 rounded-xl border border-surface-600 shrink-0">
              {CURRENCIES.map((cur) => {
                const active = currency === cur;
                return (
                  <Pressable
                    key={cur}
                    onPress={() => setCurrency(cur)}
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

          <View className="flex-row items-center justify-between px-1">
            <View className="flex-row items-center gap-1.5">
              <MaterialCommunityIcons
                name="content-save-check-outline"
                size={14}
                color={colors.success[500]}
              />
              <Typography variant="caption" muted className="text-xs">
                Se guarda en memoria automáticamente
              </Typography>
            </View>

            <Pressable onPress={() => setShowResetConfirm(true)}>
              <Typography className="text-xs font-semibold text-primary-600">
                Reiniciar
              </Typography>
            </Pressable>
          </View>
        </View>

        {/* ── Tarjeta 1: Resultado de tu Simulación ── */}
        <Card className="p-4 mb-4 gap-3 border border-surface-600/80">
          <View className="flex-row items-center gap-2.5">
            <View
              className={`w-9 h-9 rounded-xl items-center justify-center shrink-0 ${
                remainingBalance < 0
                  ? "bg-danger-500/15"
                  : freePct >= 20
                    ? "bg-success-500/15"
                    : "bg-warning-500/15"
              }`}
            >
              <MaterialCommunityIcons
                name={
                  remainingBalance < 0
                    ? "alert-octagon-outline"
                    : freePct >= 20
                      ? "check-decagram-outline"
                      : "scale-balance"
                }
                size={20}
                color={
                  remainingBalance < 0
                    ? colors.danger[500]
                    : freePct >= 20
                      ? colors.success[500]
                      : colors.warning[500]
                }
              />
            </View>
            <View className="flex-1">
              <Typography variant="label" className="text-xs">
                Balance de tu Escenario
              </Typography>
              <Typography
                variant="caption"
                className={`text-xs font-bold ${
                  remainingBalance < 0
                    ? "text-danger-500"
                    : freePct >= 20
                      ? "text-success-500"
                      : "text-warning-500"
                }`}
              >
                {remainingBalance < 0
                  ? "Déficit: Tus gastos simulados superan los ingresos"
                  : `Te queda libre el ${freePct}% de tus ingresos`}
              </Typography>
            </View>
          </View>

          {/* Totales Apilados Verticalmente */}
          <View className="gap-2">
            <View className="bg-success-500/10 border border-success-500/20 p-3 rounded-2xl">
              <Typography variant="caption" muted className="text-[11px]">
                Ingresos activos ({incomes.filter((i) => i.enabled).length})
              </Typography>
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-lg font-bold text-success-500 mt-0.5"
              >
                + {formatCurrency(totalIncome, currency)}
              </Typography>
            </View>

            <View className="bg-danger-500/10 border border-danger-500/20 p-3 rounded-2xl">
              <Typography variant="caption" muted className="text-[11px]">
                Gastos activos ({expenses.filter((e) => e.enabled).length})
              </Typography>
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-lg font-bold text-danger-500 mt-0.5"
              >
                - {formatCurrency(totalExpenses, currency)}
              </Typography>
            </View>

            <View className="bg-surface-900 border border-surface-600/80 p-3 rounded-2xl">
              <Typography variant="caption" muted className="text-[11px]">
                Restante / Margen disponible
              </Typography>
              <Typography
                numberOfLines={1}
                adjustsFontSizeToFit
                className={`text-xl font-bold mt-0.5 ${
                  remainingBalance >= 0 ? "text-success-500" : "text-danger-500"
                }`}
              >
                {formatCurrency(remainingBalance, currency)}
              </Typography>
            </View>
          </View>

          {pieSlices.length > 0 && (
            <View className="pt-1 items-center overflow-hidden">
              <PieChart
                data={pieSlices}
                size={195}
                centerTitle="Simulación"
                centerSubtitle={formatCurrency(totalIncome, currency)}
              />
            </View>
          )}
        </Card>

        {/* ── Tarjeta 2: Mis Ingresos Simulados (Libres) ── */}
        <Card className="p-4 mb-4 gap-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 mr-2">
              <Typography variant="h3">Mis Ingresos</Typography>
              <Typography variant="caption" muted className="text-xs">
                Agrega sueldos, ventas o ingresos extra a gusto
              </Typography>
            </View>
            <Button
              title="+ Ingreso"
              size="sm"
              onPress={() => handleOpenAddModal("income")}
            />
          </View>

          {incomes.length === 0 ? (
            <View className="bg-surface-900 p-4 rounded-2xl border border-dashed border-surface-600 items-center gap-2">
              <Typography variant="caption" muted className="text-center">
                No hay ingresos cargados. Agrega los ingresos que quieras
                simular.
              </Typography>
            </View>
          ) : (
            <View className="gap-2.5">
              {incomes.map((inc) => (
                <View
                  key={inc.id}
                  className={`bg-surface-900 p-3 rounded-2xl border gap-2 ${
                    inc.enabled
                      ? "border-surface-600/80"
                      : "border-surface-600/30 opacity-55"
                  }`}
                >
                  <View className="flex-row items-center justify-between">
                    <Pressable
                      onPress={() => toggleIncome(inc.id)}
                      className="flex-row items-center gap-2.5 flex-1 mr-2"
                    >
                      <MaterialCommunityIcons
                        name={
                          inc.enabled
                            ? "checkbox-marked-circle"
                            : "checkbox-blank-circle-outline"
                        }
                        size={20}
                        color={
                          inc.enabled ? colors.success[500] : colors.text.muted
                        }
                      />
                      <Typography
                        numberOfLines={1}
                        className="text-sm font-bold text-text-primary flex-1"
                      >
                        {inc.name}
                      </Typography>
                    </Pressable>

                    <View className="flex-row items-center gap-1.5 shrink-0">
                      <Pressable
                        onPress={() => handleOpenEditModal("income", inc)}
                        className="w-7 h-7 rounded-lg bg-surface-800 border border-surface-600 items-center justify-center"
                        accessibilityLabel="Editar ingreso"
                      >
                        <MaterialCommunityIcons
                          name="pencil-outline"
                          size={14}
                          color={colors.text.primary}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => removeIncome(inc.id)}
                        className="w-7 h-7 rounded-lg bg-danger-500/15 items-center justify-center"
                        accessibilityLabel="Eliminar ingreso"
                      >
                        <MaterialCommunityIcons
                          name="trash-can-outline"
                          size={14}
                          color={colors.danger[500]}
                        />
                      </Pressable>
                    </View>
                  </View>

                  {/* Ajuste rápido de monto con puntos de miles */}
                  <View className="flex-row items-center gap-2">
                    <Pressable
                      onPress={() =>
                        updateIncome(inc.id, {
                          amount: Math.max(0, inc.amount - stepUnit),
                        })
                      }
                      className="w-9 h-9 rounded-xl bg-surface-800 border border-surface-600 items-center justify-center shrink-0 active:opacity-75"
                    >
                      <MaterialCommunityIcons
                        name="minus"
                        size={16}
                        color={colors.text.primary}
                      />
                    </Pressable>

                    <TextInput
                      value={numberToMoneyInput(inc.amount)}
                      onChangeText={(txt) => {
                        const parsed = parseMoneyInput(formatMoneyInput(txt));
                        updateIncome(inc.id, {
                          amount: isNaN(parsed) ? 0 : Math.round(parsed),
                        });
                      }}
                      keyboardType="numeric"
                      style={{ minWidth: 0 }}
                      className="flex-1 bg-surface-800 px-2.5 py-1.5 rounded-xl border border-surface-600 text-center text-sm font-bold text-success-500"
                    />

                    <Pressable
                      onPress={() =>
                        updateIncome(inc.id, { amount: inc.amount + stepUnit })
                      }
                      className="w-9 h-9 rounded-xl bg-success-500/15 border border-success-500/40 items-center justify-center shrink-0 active:opacity-75"
                    >
                      <MaterialCommunityIcons
                        name="plus"
                        size={16}
                        color={colors.success[500]}
                      />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          )}
        </Card>

        {/* ── Tarjeta 3: Mis Gastos y Presupuestos Simulados (Libres, sin categorías predefinidas) ── */}
        <Card className="p-4 mb-4 gap-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 mr-2">
              <Typography variant="h3">Mis Gastos Simulados</Typography>
              <Typography variant="caption" muted className="text-xs">
                Agrega cualquier gasto o idea sin depender de categorías
              </Typography>
            </View>
            <Button
              title="+ Gasto"
              size="sm"
              onPress={() => handleOpenAddModal("expense")}
            />
          </View>

          {expenses.length === 0 ? (
            <View className="bg-surface-900 p-4 rounded-2xl border border-dashed border-surface-600 items-center gap-2">
              <Typography variant="caption" muted className="text-center">
                No hay gastos en la lista. Toca &ldquo;+ Gasto&rdquo; para armar
                tu presupuesto a medida.
              </Typography>
            </View>
          ) : (
            <View className="gap-2.5">
              {expenses.map((exp) => {
                const pct =
                  totalIncome > 0
                    ? Math.round((exp.amount / totalIncome) * 100)
                    : 0;
                const tagInfo = TAG_LABELS[exp.tag ?? "variable"];

                return (
                  <View
                    key={exp.id}
                    className={`bg-surface-900 p-3 rounded-2xl border gap-2 ${
                      exp.enabled
                        ? "border-surface-600/80"
                        : "border-surface-600/30 opacity-55"
                    }`}
                  >
                    <View className="flex-row items-center justify-between">
                      <Pressable
                        onPress={() => toggleExpense(exp.id)}
                        className="flex-row items-center gap-2.5 flex-1 mr-2"
                      >
                        <MaterialCommunityIcons
                          name={
                            exp.enabled
                              ? "checkbox-marked-circle"
                              : "checkbox-blank-circle-outline"
                          }
                          size={20}
                          color={exp.enabled ? exp.color : colors.text.muted}
                        />
                        <View className="flex-1">
                          <Typography
                            numberOfLines={1}
                            className="text-sm font-bold text-text-primary"
                          >
                            {exp.name}
                          </Typography>
                          <Typography
                            variant="caption"
                            muted
                            className="text-[10px]"
                          >
                            {tagInfo.label} • {pct}% del ingreso
                          </Typography>
                        </View>
                      </Pressable>

                      <View className="flex-row items-center gap-1.5 shrink-0">
                        <Pressable
                          onPress={() => handleOpenEditModal("expense", exp)}
                          className="w-7 h-7 rounded-lg bg-surface-800 border border-surface-600 items-center justify-center"
                          accessibilityLabel="Editar gasto"
                        >
                          <MaterialCommunityIcons
                            name="pencil-outline"
                            size={14}
                            color={colors.text.primary}
                          />
                        </Pressable>
                        <Pressable
                          onPress={() => removeExpense(exp.id)}
                          className="w-7 h-7 rounded-lg bg-danger-500/15 items-center justify-center"
                          accessibilityLabel="Eliminar gasto"
                        >
                          <MaterialCommunityIcons
                            name="trash-can-outline"
                            size={14}
                            color={colors.danger[500]}
                          />
                        </Pressable>
                      </View>
                    </View>

                    {/* Ajuste rápido de monto con puntos de miles */}
                    <View className="flex-row items-center gap-2">
                      <Pressable
                        onPress={() =>
                          updateExpense(exp.id, {
                            amount: Math.max(0, exp.amount - stepUnit),
                          })
                        }
                        className="w-9 h-9 rounded-xl bg-surface-800 border border-surface-600 items-center justify-center shrink-0 active:opacity-75"
                      >
                        <MaterialCommunityIcons
                          name="minus"
                          size={16}
                          color={colors.text.primary}
                        />
                      </Pressable>

                      <TextInput
                        value={numberToMoneyInput(exp.amount)}
                        onChangeText={(txt) => {
                          const parsed = parseMoneyInput(formatMoneyInput(txt));
                          updateExpense(exp.id, {
                            amount: isNaN(parsed) ? 0 : Math.round(parsed),
                          });
                        }}
                        keyboardType="numeric"
                        style={{ minWidth: 0 }}
                        className="flex-1 bg-surface-800 px-2.5 py-1.5 rounded-xl border border-surface-600 text-center text-sm font-bold text-text-primary"
                      />

                      <Pressable
                        onPress={() =>
                          updateExpense(exp.id, {
                            amount: exp.amount + stepUnit,
                          })
                        }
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
          )}

          {/* Botón opcional para importar compromisos reales como base editable */}
          <Pressable
            onPress={handleImportRealCommitments}
            className="mt-1 bg-surface-900 border border-surface-600/80 py-2.5 px-3 rounded-2xl flex-row items-center justify-center gap-2 active:opacity-80"
          >
            <MaterialCommunityIcons
              name="database-import-outline"
              size={16}
              color={colors.primary[600]}
            />
            <Typography className="text-xs font-semibold text-primary-600">
              Traer mis fijos y cuotas reales a la lista
            </Typography>
          </Pressable>
        </Card>
      </ScrollView>

      {/* Modal Agregar / Editar Ingreso o Gasto Libre */}
      <Modal
        visible={modalMode !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setModalMode(null)}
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
            onPress={() => setModalMode(null)}
          />

          <View className="w-full max-w-sm bg-surface-800 rounded-3xl p-5 border border-surface-600/80 shadow-xl gap-4">
            <View className="flex-row items-center justify-between">
              <Typography variant="h3">
                {editingItemId
                  ? modalMode === "income"
                    ? "Editar ingreso"
                    : "Editar gasto"
                  : modalMode === "income"
                    ? "Agregar ingreso simulado"
                    : "Agregar gasto simulado"}
              </Typography>
              <Pressable
                onPress={() => setModalMode(null)}
                className="w-8 h-8 rounded-full bg-surface-700 items-center justify-center"
              >
                <MaterialCommunityIcons
                  name="close"
                  size={16}
                  color={colors.text.secondary}
                />
              </Pressable>
            </View>

            <View className="gap-1.5">
              <Typography variant="label" className="text-xs">
                Concepto / Nombre libre
              </Typography>
              <TextInput
                value={itemName}
                onChangeText={setItemName}
                placeholder={
                  modalMode === "income"
                    ? "Ej: Sueldo, Freelance, Aguinaldo..."
                    : "Ej: Alquiler, Salidas, Zapatillas, Viaje..."
                }
                placeholderTextColor={colors.text.muted}
                style={{ minWidth: 0 }}
                className="bg-surface-900 px-3.5 py-2.5 rounded-2xl border border-surface-600 text-text-primary text-sm font-semibold"
              />
            </View>

            <View className="gap-1.5">
              <Typography variant="label" className="text-xs">
                Monto ({currency})
              </Typography>
              <TextInput
                value={itemAmountStr}
                onChangeText={(txt) => setItemAmountStr(formatMoneyInput(txt))}
                placeholder="0"
                placeholderTextColor={colors.text.muted}
                keyboardType="decimal-pad"
                style={{ minWidth: 0, fontFamily: "Inter_700Bold" }}
                className="bg-surface-900 px-3.5 py-2.5 rounded-2xl border border-surface-600 text-text-primary text-lg font-bold"
              />
            </View>

            {modalMode === "expense" && (
              <View className="gap-1.5">
                <Typography variant="label" className="text-xs">
                  Tipo de gasto (opcional)
                </Typography>
                <View className="flex-row gap-2">
                  {(
                    ["fixed", "variable", "savings"] as SimulatedExpenseTag[]
                  ).map((tag) => {
                    const active = itemTag === tag;
                    return (
                      <Pressable
                        key={tag}
                        onPress={() => setItemTag(tag)}
                        style={{ minWidth: 0 }}
                        className={`flex-1 py-2 px-1.5 rounded-xl border items-center gap-1 ${
                          active
                            ? "bg-primary-600/15 border-primary-600"
                            : "bg-surface-900 border-surface-600"
                        }`}
                      >
                        <MaterialCommunityIcons
                          name={TAG_LABELS[tag].icon}
                          size={15}
                          color={
                            active ? colors.primary[600] : colors.text.secondary
                          }
                        />
                        <Typography
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          className={`text-[10px] font-bold ${
                            active ? "text-primary-600" : "text-text-secondary"
                          }`}
                        >
                          {TAG_LABELS[tag].label.split(" / ")[0]}
                        </Typography>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            <View className="pt-1">
              <Button
                title={editingItemId ? "Guardar cambios" : "Agregar a la lista"}
                onPress={handleSaveItem}
                disabled={
                  !itemName.trim() ||
                  !itemAmountStr ||
                  isNaN(parseMoneyInput(itemAmountStr))
                }
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Confirmar Reinicio */}
      <ConfirmModal
        visible={showResetConfirm}
        title="¿Reiniciar simulador?"
        message="Se restaurarán los ingresos y gastos de ejemplo en el simulador. ¿Deseas continuar?"
        confirmText="Reiniciar"
        cancelText="Cancelar"
        confirmVariant="danger"
        icon="refresh"
        onConfirm={() => {
          resetSimulator();
          setShowResetConfirm(false);
        }}
        onCancel={() => setShowResetConfirm(false)}
      />
    </SafeAreaView>
  );
}
