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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Card, Typography } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import {
  formatCurrency,
  formatMoneyInput,
  parseMoneyInput,
} from "@/utils/formatters";
import { simulateInstallmentPurchase } from "@/utils/credit-analytics";
import type { Currency } from "@/types";

interface InstallmentSimulatorModalProps {
  visible: boolean;
  onClose: () => void;
  cardName: string;
  currency: Currency;
  availableLimit?: number;
  onProceedToRegister?: (params: {
    cashPrice: number;
    totalFinanced: number;
    installmentsCount: number;
  }) => void;
}

const INSTALLMENT_PRESETS = [3, 6, 9, 12, 18, 24];

export function InstallmentSimulatorModal({
  visible,
  onClose,
  cardName,
  currency,
  availableLimit,
  onProceedToRegister,
}: InstallmentSimulatorModalProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [cashStr, setCashStr] = useState("");
  const [financedStr, setFinancedStr] = useState("");
  const [count, setCount] = useState(6);
  const [inflationStr, setInflationStr] = useState(currency === "ARS" ? "3" : "0,3");

  const cashPrice = parseMoneyInput(cashStr);
  const parsedFinanced = parseMoneyInput(financedStr);
  const effectiveCash = Number.isFinite(cashPrice) && cashPrice > 0 ? cashPrice : 0;
  const effectiveFinanced =
    Number.isFinite(parsedFinanced) && parsedFinanced > 0
      ? Math.max(effectiveCash, parsedFinanced)
      : effectiveCash;
  const monthlyInf = parseMoneyInput(inflationStr);

  const result = useMemo(
    () =>
      simulateInstallmentPurchase({
        cashPrice: effectiveCash,
        totalFinanced: effectiveFinanced,
        installmentsCount: count,
        monthlyInflationPct: Number.isFinite(monthlyInf) ? monthlyInf : 0,
        currentAvailableLimit: availableLimit,
      }),
    [effectiveCash, effectiveFinanced, count, monthlyInf, availableLimit],
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 justify-end bg-black/60"
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          className="bg-surface-900 rounded-t-3xl border-t border-surface-600 max-h-[90%]"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <View className="flex-row items-center justify-between px-5 pt-5 pb-3 border-b border-surface-600/60">
            <View className="flex-1 pr-3">
              <Typography variant="h2">Simulador de compra</Typography>
              <Typography variant="caption" muted numberOfLines={1}>
                {cardName} • Analiza costo financiero antes de comprar
              </Typography>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cerrar simulador"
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
            contentContainerClassName="px-5 py-4 gap-4"
            keyboardShouldPersistTaps="handled"
          >
            {/* Precio de contado vs financiado */}
            <View className="flex-row gap-3">
              <View className="flex-1 gap-1.5">
                <Typography variant="label">Precio contado ({currency})</Typography>
                <TextInput
                  value={cashStr}
                  onChangeText={(t) => setCashStr(formatMoneyInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="Ej. 100.000"
                  placeholderTextColor={colors.text.muted}
                  className="bg-surface-800 border border-surface-600 rounded-xl px-3.5 py-2.5 text-text-primary font-semibold"
                />
              </View>
              <View className="flex-1 gap-1.5">
                <Typography variant="label">Total financiado</Typography>
                <TextInput
                  value={financedStr}
                  onChangeText={(t) => setFinancedStr(formatMoneyInput(t))}
                  keyboardType="decimal-pad"
                  placeholder="Igual si sin interés"
                  placeholderTextColor={colors.text.muted}
                  className="bg-surface-800 border border-surface-600 rounded-xl px-3.5 py-2.5 text-text-primary font-semibold"
                />
              </View>
            </View>

            {/* Cantidad de cuotas */}
            <View className="gap-1.5">
              <Typography variant="label">Cantidad de cuotas</Typography>
              <View className="flex-row flex-wrap gap-2">
                {INSTALLMENT_PRESETS.map((n) => {
                  const selected = count === n;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => setCount(n)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      className={`px-3.5 py-2 rounded-xl border ${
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
                        {n}x
                      </Typography>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Inflación mensual estimada */}
            <View className="flex-row items-center justify-between gap-3 bg-surface-800 border border-surface-600/60 rounded-xl px-3.5 py-2.5">
              <View className="flex-1">
                <Typography className="text-xs font-semibold text-text-primary">
                  Inflación mensual estimada (%)
                </Typography>
                <Typography variant="caption" muted className="text-[11px]">
                  Para comparar valor real presente de las cuotas
                </Typography>
              </View>
              <TextInput
                value={inflationStr}
                onChangeText={(t) => setInflationStr(t.replace(/[^0-9.,]/g, ""))}
                keyboardType="decimal-pad"
                className="w-20 bg-surface-700 rounded-lg px-2.5 py-1.5 text-right text-text-primary font-bold"
              />
            </View>

            {/* Resultados de la simulación */}
            {effectiveCash > 0 && (
              <Card className="gap-3 border border-primary-500/30">
                <View className="flex-row items-center justify-between">
                  <View>
                    <Typography variant="caption" muted>
                      Cuota mensual ({count} cuotas)
                    </Typography>
                    <Typography className="text-xl font-bold text-text-primary">
                      {formatCurrency(result.firstInstallment, currency)}
                    </Typography>
                  </View>
                  <View
                    className={`px-2.5 py-1 rounded-full ${
                      result.surchargeCents === 0
                        ? "bg-success-500/15"
                        : result.financingBeatsCash
                          ? "bg-success-500/15"
                          : "bg-warning-500/15"
                    }`}
                  >
                    <Typography
                      className={`text-xs font-bold ${
                        result.surchargeCents === 0 || result.financingBeatsCash
                          ? "text-success-500"
                          : "text-warning-500"
                      }`}
                    >
                      {result.surchargeCents === 0
                        ? "Sin interés"
                        : result.financingBeatsCash
                          ? "Conviene financiar"
                          : `+${result.surchargePercent}% recargo`}
                    </Typography>
                  </View>
                </View>

                <View className="flex-row gap-2">
                  <View className="flex-1 bg-surface-700/60 p-2.5 rounded-xl">
                    <Typography variant="caption" muted className="text-[10px]">
                      Costo financiero
                    </Typography>
                    <Typography className="text-sm font-bold text-danger-500">
                      {formatCurrency(result.surcharge, currency)}
                    </Typography>
                    <Typography variant="caption" muted className="text-[10px]">
                      TEM {result.implicitMonthlyRatePct}% • TEA {result.implicitTeaPct}%
                    </Typography>
                  </View>
                  <View className="flex-1 bg-surface-700/60 p-2.5 rounded-xl">
                    <Typography variant="caption" muted className="text-[10px]">
                      Valor presente real
                    </Typography>
                    <Typography className="text-sm font-bold text-text-primary">
                      {formatCurrency(result.presentValue, currency)}
                    </Typography>
                    <Typography variant="caption" muted className="text-[10px]">
                      vs {formatCurrency(effectiveCash, currency)} contado
                    </Typography>
                  </View>
                </View>

                {result.remainingLimitAfterPurchase !== null && (
                  <View
                    className={`flex-row items-center justify-between px-3 py-2 rounded-xl ${
                      result.exceedsLimit
                        ? "bg-danger-500/15 border border-danger-500/40"
                        : "bg-surface-700/50"
                    }`}
                  >
                    <Typography variant="caption" muted>
                      Límite disponible luego de comprar:
                    </Typography>
                    <Typography
                      className={`text-xs font-bold ${
                        result.exceedsLimit
                          ? "text-danger-500"
                          : "text-success-500"
                      }`}
                    >
                      {formatCurrency(
                        result.remainingLimitAfterPurchase,
                        currency,
                      )}
                    </Typography>
                  </View>
                )}
              </Card>
            )}

            <View className="flex-row gap-2.5 pt-1">
              <View className="flex-1">
                <Button title="Cerrar" variant="secondary" onPress={onClose} />
              </View>
              {onProceedToRegister && effectiveCash > 0 && (
                <View className="flex-1">
                  <Button
                    title="Registrar compra"
                    onPress={() => {
                      onProceedToRegister({
                        cashPrice: effectiveCash,
                        totalFinanced: effectiveFinanced,
                        installmentsCount: count,
                      });
                      onClose();
                    }}
                  />
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
