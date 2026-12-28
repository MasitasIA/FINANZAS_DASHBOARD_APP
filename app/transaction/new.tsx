import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import {
  Button,
  Card,
  DatePickerInput,
  SegmentedControl,
  Typography,
} from "@/components/ui";
import { showToast } from "@/store/toast.store";
import { useCreateTransaction } from "@/hooks/useTransactions";
import { useCreateInstallment } from "@/hooks/useInstallments";
import { useAccounts } from "@/hooks/useAccounts";
import { useGoals } from "@/hooks/useGoals";
import { useCategories } from "@/hooks/useCategories";
import { useExchangeRates } from "@/hooks/useExchangeRates";
import { convertCurrency } from "@/utils/exchange";
import type { TransactionType, Currency, IconName } from "@/types";
import { useAppTheme } from "@/theme/useAppTheme";
import {
  formatCurrency,
  formatMoneyInput,
  getLocalDateString,
  numberToMoneyInput,
  parseMoneyInput,
} from "@/utils/formatters";

export default function NewTransactionScreen() {
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{
    type?: TransactionType;
    accountId?: string;
    toAccountId?: string;
  }>();
  const initialType: TransactionType = params.type ?? "expense";
  const [type, setType] = useState<TransactionType>(initialType);
  const [amount, setAmount] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  );
  const [detail, setDetail] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    params.accountId ?? null,
  );
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [selectedToAccountId, setSelectedToAccountId] = useState<string | null>(
    params.toAccountId ?? null,
  );
  const [toAmountStr, setToAmountStr] = useState<string>("");
  const [installmentsCount, setInstallmentsCount] = useState<number>(1);
  const [cashPrice, setCashPrice] = useState<string>("");
  const [txDate, setTxDate] = useState<string>(getLocalDateString());
  const [tagsInput, setTagsInput] = useState<string>("");
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [receiptName, setReceiptName] = useState<string | null>(null);

  const parsedTags = tagsInput
    .split(",")
    .map((t) => t.trim().replace(/^#+/, "").toLowerCase())
    .filter(Boolean)
    .slice(0, 8);

  const handlePickReceipt = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ["image/*", "application/pdf"],
        copyToCacheDirectory: false,
      });
      if (!res.canceled && res.assets && res.assets[0]) {
        setReceiptUri(res.assets[0].uri);
        setReceiptName(res.assets[0].name || "Comprobante");
      }
    } catch {
      // Cancelado o no soportado
    }
  };

  const { rates } = useExchangeRates();

  const { data: accountsData } = useAccounts();
  const accounts = accountsData?.data ?? [];

  const { data: goalsData } = useGoals();
  const activeGoals = (goalsData?.data ?? []).filter(
    (g) => g.status === "active",
  );

  const { data: categoriesData, isLoading: loadingCategories } =
    useCategories();
  const allCategories = categoriesData?.data ?? [];

  const isTransfer = type === "transfer";
  const isDirectGoalIncome = type === "income" && Boolean(selectedGoalId);
  const selectedGoal = activeGoals.find((g) => g.id === selectedGoalId);

  // Origen sugerido
  const defaultOrigin =
    accounts.find(
      (a) =>
        a.id !== (selectedToAccountId ?? params.toAccountId) &&
        a.type !== "credit",
    ) ?? accounts[0];
  const activeAccountId = isDirectGoalIncome
    ? "direct-goal"
    : (selectedAccountId ?? defaultOrigin?.id ?? null);

  // Moneda de la cuenta o meta seleccionada
  const originAccount = accounts.find((a) => a.id === activeAccountId);
  const activeCurrency: Currency = isDirectGoalIncome
    ? (selectedGoal?.currency ?? "ARS")
    : (originAccount?.currency ?? "ARS");

  // Destino sugerido para transferencia
  const defaultDestination = accounts.find((a) => a.id !== activeAccountId);
  const activeToAccountId =
    selectedToAccountId ?? params.toAccountId ?? defaultDestination?.id ?? null;

  const isCreditCard = type === "expense" && originAccount?.type === "credit";
  const { mutate, isPending } = useCreateTransaction();
  const createInstallmentMutation = useCreateInstallment();
  const isActionPending = isPending || createInstallmentMutation.isPending;

  const toAccount = accounts.find((a) => a.id === activeToAccountId);
  const isCrossCurrencyTransfer = Boolean(
    isTransfer && toAccount && toAccount.currency !== activeCurrency,
  );
  const currentCategories = allCategories.filter(
    (c) =>
      c.type === type &&
      c.id !== "cat-savings" &&
      c.id !== "cat-balance-adjustment",
  );
  const selectedCat =
    currentCategories.find((c) => c.id === selectedCategoryId) ??
    currentCategories[0];

  const handleAmountChange = (txt: string) => {
    const formatted = formatMoneyInput(txt);
    setAmount(formatted);
    if (isCrossCurrencyTransfer && toAccount) {
      const num = parseMoneyInput(formatted);
      if (!isNaN(num) && num > 0) {
        const converted = convertCurrency(
          num,
          activeCurrency,
          toAccount.currency,
          rates,
          "oficial",
        );
        setToAmountStr(numberToMoneyInput(converted));
      } else {
        setToAmountStr("");
      }
    }
  };

  const handleTypeChange = (newType: TransactionType) => {
    setType(newType);
    if (newType !== "income") {
      setSelectedGoalId(null);
    }
    const firstCat = allCategories.find(
      (c) =>
        c.type === newType &&
        c.id !== "cat-savings" &&
        c.id !== "cat-balance-adjustment",
    );
    setSelectedCategoryId(firstCat?.id ?? null);
  };

  const parsedAmount = parseMoneyInput(amount);
  const parsedToAmount = isCrossCurrencyTransfer
    ? parseMoneyInput(toAmountStr)
    : parsedAmount;

  const isSubmitDisabled =
    !amount ||
    isNaN(parsedAmount) ||
    parsedAmount <= 0 ||
    (!activeAccountId && !isDirectGoalIncome) ||
    !selectedCat ||
    (isTransfer &&
      (!activeToAccountId ||
        activeToAccountId === activeAccountId ||
        (isCrossCurrencyTransfer &&
          (isNaN(parsedToAmount) || parsedToAmount <= 0))));

  const handleSubmit = () => {
    if (isSubmitDisabled || !selectedCat || !activeAccountId) return;

    const categoryName =
      selectedCat.name ?? (isTransfer ? "Transferencia" : "Transacción");
    const trimmedDetail = detail.trim();
    const finalDescription = isDirectGoalIncome && selectedGoal
      ? trimmedDetail
        ? `${categoryName} - ${trimmedDetail} (Meta: ${selectedGoal.name})`
        : `Ingreso directo a meta: ${selectedGoal.name}`
      : trimmedDetail
        ? `${categoryName} - ${trimmedDetail}`
        : categoryName;

    if (isCreditCard && installmentsCount > 1) {
      const parsedCash = cashPrice
        ? parseMoneyInput(cashPrice)
        : parsedAmount;
      createInstallmentMutation.mutate(
        {
          accountId: activeAccountId,
          description: finalDescription,
          totalAmount: parsedAmount,
          cashPrice: isNaN(parsedCash) ? parsedAmount : parsedCash,
          installmentsCount,
          firstDueDate: txDate,
          categoryId: selectedCat.id,
        },
        {
          onSuccess: () => {
            showToast({
              type: "success",
              title: "Compra en cuotas registrada",
            });
            router.back();
          },
          onError: () => {
            showToast({
              type: "error",
              title: "No se pudo registrar la cuota",
            });
          },
        },
      );
      return;
    }

    mutate(
      {
        type,
        amount: parsedAmount,
        toAmount:
          isTransfer && isCrossCurrencyTransfer ? parsedToAmount : undefined,
        description: finalDescription,
        note: trimmedDetail || undefined,
        accountId: isDirectGoalIncome ? "direct-goal" : activeAccountId,
        goalId: isDirectGoalIncome && selectedGoal ? selectedGoal.id : undefined,
        toAccountId: isTransfer ? (activeToAccountId ?? undefined) : undefined,
        categoryId: selectedCat.id,
        currency: activeCurrency,
        date: txDate || getLocalDateString(),
        tags: parsedTags.length > 0 ? parsedTags : undefined,
        receiptUri: receiptUri ?? undefined,
      },
      {
        onSuccess: () => {
          showToast({
            type: "success",
            title:
              type === "income"
                ? "Ingreso registrado"
                : type === "transfer"
                  ? "Transferencia registrada"
                  : "Gasto registrado",
          });
          router.back();
        },
        onError: () => {
          showToast({
            type: "error",
            title: "No se pudo guardar el movimiento",
          });
        },
      },
    );
  };

  return (
    <SafeAreaView edges={["bottom"]} className="flex-1 bg-surface-900">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="px-4 py-6 gap-5"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── Tipo ─────────────────────────────────────────── */}
          <SegmentedControl
            value={type}
            onChange={handleTypeChange}
            options={[
              { value: "expense", label: "Gasto", icon: "arrow-top-right" },
              { value: "income", label: "Ingreso", icon: "arrow-bottom-left" },
              {
                value: "transfer",
                label: "Transferir",
                icon: "swap-horizontal",
              },
            ]}
          />

          {/* ── Importe ─────────────────────────────────────── */}
          <Card>
            <View className="flex-row items-center justify-between mb-2">
              <Typography variant="label">
                Importe ({activeCurrency})
              </Typography>
              <View className="px-2 py-0.5 rounded bg-surface-700">
                <Typography className="text-xs font-bold text-text-secondary">
                  {activeCurrency}
                </Typography>
              </View>
            </View>
            <TextInput
              value={amount}
              onChangeText={handleAmountChange}
              placeholder="0,00"
              placeholderTextColor={colors.text.muted}
              keyboardType="decimal-pad"
              className="text-3xl font-bold text-text-primary"
              style={{ fontFamily: "Inter_700Bold" }}
            />
          </Card>

          {/* ── Conversión multimoneda en transferencia ─────────── */}
          {isCrossCurrencyTransfer && toAccount && (
            <Card className="gap-2 border border-primary-600/30">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-1.5">
                  <MaterialCommunityIcons
                    name="swap-horizontal"
                    size={18}
                    color={colors.primary[500]}
                  />
                  <Typography variant="label">
                    Importe que ingresa en destino ({toAccount.currency})
                  </Typography>
                </View>
                <View className="px-2 py-0.5 rounded bg-primary-600/15">
                  <Typography className="text-xs font-bold text-primary-600">
                    {activeCurrency} → {toAccount.currency}
                  </Typography>
                </View>
              </View>
              <TextInput
                value={toAmountStr}
                onChangeText={(txt) => setToAmountStr(formatMoneyInput(txt))}
                placeholder="0,00"
                placeholderTextColor={colors.text.muted}
                keyboardType="decimal-pad"
                className="text-2xl font-bold text-primary-600"
                style={{ fontFamily: "Inter_700Bold" }}
              />
              <Typography variant="caption" muted className="text-[11px]">
                Calculado automáticamente según tipo de cambio oficial. Puedes ajustarlo al valor exacto de tu operación.
              </Typography>
            </Card>
          )}

          {/* ── Plan de cuotas (solo para Tarjeta de Crédito) ──── */}
          {isCreditCard && (
            <Card className="gap-3">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <MaterialCommunityIcons
                    name="credit-card-clock"
                    size={18}
                    color={colors.primary[500]}
                  />
                  <Typography variant="label">Plan de cuotas</Typography>
                </View>
                <Typography
                  variant="caption"
                  className="font-semibold text-primary-600"
                >
                  {installmentsCount === 1
                    ? "1 pago (contado)"
                    : !isNaN(parsedAmount) && parsedAmount > 0
                      ? `${installmentsCount} cuotas de ${formatCurrency(
                          parsedAmount / installmentsCount,
                          activeCurrency,
                        )}`
                      : `${installmentsCount} cuotas`}
                </Typography>
              </View>

              <View className="flex-row flex-wrap gap-2">
                {[1, 3, 6, 9, 12, 18, 24].map((count) => {
                  const isSel = installmentsCount === count;
                  return (
                    <Pressable
                      key={count}
                      onPress={() => setInstallmentsCount(count)}
                      className={`px-3 py-1.5 rounded-xl border ${
                        isSel
                          ? "bg-primary-600 border-primary-600"
                          : "bg-surface-700/60 border-transparent active:bg-surface-600"
                      }`}
                    >
                      <Typography
                        className={`text-xs font-semibold ${
                          isSel ? "text-white" : "text-text-primary"
                        }`}
                      >
                        {count === 1 ? "1 pago" : `${count} cuotas`}
                      </Typography>
                    </Pressable>
                  );
                })}
              </View>

              {installmentsCount > 1 && (
                <View className="pt-2 border-t border-surface-600/40 gap-2">
                  <Typography variant="label" className="text-xs">
                    Precio de contado (opcional para cálculo de recargo)
                  </Typography>
                  <TextInput
                    value={cashPrice}
                    onChangeText={(txt) => setCashPrice(formatMoneyInput(txt))}
                    placeholder="Mismo importe si es sin interés"
                    placeholderTextColor={colors.text.muted}
                    keyboardType="decimal-pad"
                    className="bg-surface-700/60 p-2.5 rounded-xl text-text-primary text-sm font-semibold"
                  />
                  {Boolean(
                    cashPrice &&
                      !isNaN(parseMoneyInput(cashPrice)) &&
                      parseMoneyInput(cashPrice) < parsedAmount,
                  ) && (
                    <View className="flex-row items-center gap-1.5 bg-warning-500/10 px-2.5 py-1.5 rounded-lg border border-warning-500/20">
                      <MaterialCommunityIcons
                        name="alert-circle-outline"
                        size={14}
                        color="#f79009"
                      />
                      <Typography className="text-xs text-warning-500 font-medium">
                        {`Recargo financiero: +${formatCurrency(
                          parsedAmount - parseMoneyInput(cashPrice),
                          activeCurrency,
                        )} (${(
                          ((parsedAmount - parseMoneyInput(cashPrice)) /
                            parseMoneyInput(cashPrice)) *
                          100
                        ).toFixed(1)}%)`}
                      </Typography>
                    </View>
                  )}
                </View>
              )}
            </Card>
          )}

          {/* ── Categoría descriptiva ───────────────────────── */}
          <Card className="gap-3">
            <View className="flex-row items-center justify-between">
              <Typography variant="label">Categoría</Typography>
              <Typography
                variant="caption"
                className="font-semibold text-primary-600"
              >
                {selectedCat?.name ?? ""}
              </Typography>
            </View>

            {loadingCategories ? (
              <View className="py-4 items-center">
                <ActivityIndicator color={colors.primary[500]} />
              </View>
            ) : (
              <View className="flex-row flex-wrap gap-2">
                {currentCategories.map((cat) => {
                  const isSelected = selectedCat?.id === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => setSelectedCategoryId(cat.id)}
                      className={`flex-row items-center px-3 py-2 rounded-2xl gap-2 border ${
                        isSelected
                          ? "bg-primary-50 border-primary-600"
                          : "bg-surface-700/60 border-transparent active:bg-surface-600"
                      }`}
                    >
                      <View
                        className="w-6 h-6 rounded-lg items-center justify-center"
                        style={{
                          backgroundColor: isSelected
                            ? cat.color
                            : cat.color + "25",
                        }}
                      >
                        <MaterialCommunityIcons
                          name={
                            (cat.icon as keyof typeof MaterialCommunityIcons.glyphMap) ||
                            "tag"
                          }
                          size={14}
                          color={isSelected ? colors.white : cat.color}
                        />
                      </View>
                      <Typography
                        className={`text-sm ${
                          isSelected
                            ? "font-semibold text-primary-700"
                            : "text-text-primary"
                        }`}
                      >
                        {cat.name}
                      </Typography>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Card>

          {/* ── Detalle adicional (opcional) ─────────────────── */}
          <Card>
            <Typography variant="label" className="mb-2">
              Detalle adicional (opcional)
            </Typography>
            <TextInput
              value={detail}
              onChangeText={setDetail}
              placeholder={
                isTransfer
                  ? `Ej: Pago de tarjeta ${toAccount?.name ?? ""}`
                  : type === "expense"
                    ? "Ej: Supermercado, Almuerzo, Factura..."
                    : "Ej: Sueldo mensual, Bono, Depósito..."
              }
              placeholderTextColor={colors.text.muted}
              className="text-base text-text-primary"
              style={{ fontFamily: "Inter_400Regular" }}
            />
          </Card>

          {/* ── Selección de cuentas ──────────────────────────── */}
          {isTransfer ? (
            <View className="gap-4">
              {/* Origen */}
              <View className="gap-2">
                <Typography variant="label">
                  Cuenta origen (de donde sale el dinero)
                </Typography>
                <View className="gap-2">
                  {accounts.map((acc) => {
                    const isSelected = activeAccountId === acc.id;
                    return (
                      <Pressable
                        key={`from-${acc.id}`}
                        onPress={() => setSelectedAccountId(acc.id)}
                        className={`flex-row items-center justify-between px-4 py-3 rounded-2xl ${
                          isSelected
                            ? "bg-primary-600"
                            : "bg-surface-800 border border-surface-600/70"
                        }`}
                      >
                        <Typography
                          className={isSelected ? "text-white font-medium" : ""}
                        >
                          {acc.name}
                        </Typography>
                        <Typography
                          variant="caption"
                          className={isSelected ? "text-white/80" : ""}
                          muted={!isSelected}
                        >
                          {acc.type === "credit"
                            ? "Tarjeta de crédito"
                            : acc.currency}
                        </Typography>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Destino */}
              <View className="gap-2">
                <Typography variant="label">
                  Cuenta destino / Tarjeta a pagar
                </Typography>
                <View className="gap-2">
                  {accounts.map((acc) => {
                    const isSelected = activeToAccountId === acc.id;
                    const isSameAsOrigin = activeAccountId === acc.id;
                    return (
                      <Pressable
                        key={`to-${acc.id}`}
                        disabled={isSameAsOrigin}
                        onPress={() => setSelectedToAccountId(acc.id)}
                        className={`flex-row items-center justify-between px-4 py-3 rounded-2xl ${
                          isSelected
                            ? "bg-primary-600"
                            : isSameAsOrigin
                              ? "bg-surface-700/60 opacity-50"
                              : "bg-surface-800 border border-surface-600/70"
                        }`}
                      >
                        <Typography
                          className={isSelected ? "text-white font-medium" : ""}
                        >
                          {acc.name}
                        </Typography>
                        <Typography
                          variant="caption"
                          className={isSelected ? "text-white/80" : ""}
                          muted={!isSelected}
                        >
                          {isSameAsOrigin
                            ? "Misma cuenta"
                            : acc.type === "credit"
                              ? "Tarjeta (pago)"
                              : acc.currency}
                        </Typography>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          ) : (
            <View className="gap-4">
              <View className="gap-2">
                <Typography variant="label">Cuenta</Typography>
                {accounts.map((acc) => {
                  const isSelected =
                    !isDirectGoalIncome && activeAccountId === acc.id;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => {
                        setSelectedGoalId(null);
                        setSelectedAccountId(acc.id);
                      }}
                      className={`flex-row items-center justify-between px-4 py-3 rounded-2xl ${
                        isSelected
                          ? "bg-primary-600"
                          : "bg-surface-800 border border-surface-600/70"
                      }`}
                    >
                      <Typography
                        className={isSelected ? "text-white font-medium" : ""}
                      >
                        {acc.name}
                      </Typography>
                      <Typography
                        variant="caption"
                        className={isSelected ? "text-white/80" : ""}
                        muted={!isSelected}
                      >
                        {acc.type === "credit"
                          ? "Tarjeta de crédito"
                          : acc.currency}
                      </Typography>
                    </Pressable>
                  );
                })}
                {accounts.length === 0 && (
                  <View className="items-start gap-2 pt-1">
                    <Typography variant="caption" muted>
                      Aún no tienes cuentas registradas.
                    </Typography>
                    <Button
                      title="Crear cuenta"
                      size="sm"
                      variant="secondary"
                      onPress={() => router.push("/accounts/new")}
                    />
                  </View>
                )}
              </View>

              {type === "income" && activeGoals.length > 0 && (
                <View className="gap-2">
                  <Typography variant="label">
                    O ingresar directo a una Meta de Ahorro (suma en reportes)
                  </Typography>
                  {activeGoals.map((goal) => {
                    const isSelected = selectedGoalId === goal.id;
                    return (
                      <Pressable
                        key={goal.id}
                        onPress={() => setSelectedGoalId(goal.id)}
                        className={`flex-row items-center justify-between px-4 py-3 rounded-2xl ${
                          isSelected
                            ? "bg-success-500"
                            : "bg-surface-800 border border-surface-600/70"
                        }`}
                      >
                        <View className="flex-row items-center gap-2">
                          <MaterialCommunityIcons
                            name={(goal.icon as IconName) || "piggy-bank"}
                            size={18}
                            color={isSelected ? colors.white : goal.color}
                          />
                          <Typography
                            className={
                              isSelected ? "text-white font-medium" : ""
                            }
                          >
                            {goal.name}
                          </Typography>
                        </View>
                        <Typography
                          variant="caption"
                          className={isSelected ? "text-white/80" : ""}
                          muted={!isSelected}
                        >
                          Meta ({goal.currency})
                        </Typography>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* ── Fecha, Etiquetas y Comprobante ──────────────── */}
          <View className="gap-3">
            <View className="gap-1.5">
              <Typography variant="label">Fecha del movimiento</Typography>
              <DatePickerInput
                title="Fecha del movimiento"
                value={txDate}
                onChange={setTxDate}
              />
            </View>

            <View className="gap-1.5">
              <Typography variant="label">
                Etiquetas (separadas por coma, opcional)
              </Typography>
              <TextInput
                value={tagsInput}
                onChangeText={setTagsInput}
                placeholder="Ej. super, viaje, reembolsable"
                placeholderTextColor={colors.text.muted}
                className="bg-surface-800 border border-surface-600/70 rounded-2xl px-4 py-3 text-text-primary text-sm"
              />
              {parsedTags.length > 0 && (
                <View className="flex-row flex-wrap gap-1.5 pt-0.5">
                  {parsedTags.map((tg) => (
                    <View
                      key={tg}
                      className="px-2.5 py-1 rounded-full bg-primary-600/15"
                    >
                      <Typography className="text-[11px] font-semibold text-primary-500">
                        #{tg}
                      </Typography>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View className="flex-row items-center justify-between bg-surface-800 border border-surface-600/70 rounded-2xl px-4 py-3">
              <View className="flex-row items-center gap-2.5 flex-1 mr-2">
                <MaterialCommunityIcons
                  name="paperclip"
                  size={18}
                  color={receiptUri ? colors.success[500] : colors.text.muted}
                />
                <Typography
                  variant="caption"
                  className="flex-1 text-text-primary"
                  numberOfLines={1}
                >
                  {receiptName ? receiptName : "Adjuntar comprobante (opcional)"}
                </Typography>
              </View>
              {receiptUri ? (
                <Pressable
                  onPress={() => {
                    setReceiptUri(null);
                    setReceiptName(null);
                  }}
                >
                  <Typography className="text-xs font-bold text-danger-500">
                    Quitar
                  </Typography>
                </Pressable>
              ) : (
                <Pressable onPress={handlePickReceipt}>
                  <Typography className="text-xs font-bold text-primary-500">
                    Adjuntar
                  </Typography>
                </Pressable>
              )}
            </View>
          </View>

          {/* ── Guardar ──────────────────────────────────────── */}
          <Button
            title={
              isTransfer && toAccount?.type === "credit"
                ? "Registrar pago de tarjeta"
                : isTransfer
                  ? "Realizar transferencia"
                  : type === "expense"
                    ? "Guardar gasto"
                    : "Guardar ingreso"
            }
            onPress={handleSubmit}
            loading={isActionPending}
            disabled={isSubmitDisabled}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
