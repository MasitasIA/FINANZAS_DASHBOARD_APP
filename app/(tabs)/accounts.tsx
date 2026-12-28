import { useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ListSkeleton,
  PressableScale,
  SectionHeader,
  SegmentedControl,
  Typography,
} from "@/components/ui";
import { AccountCard } from "@/components/accounts/AccountCard";
import { JoinWithCodeModal } from "@/components/shared/ShareModals";
import { useAccounts } from "@/hooks/useAccounts";
import { useGoals } from "@/hooks/useGoals";
import { useRecurringExpenses } from "@/hooks/useRecurringExpenses";
import { useThemeStore } from "@/store/theme.store";
import type { Currency } from "@/types";
import { formatCurrency } from "@/utils/formatters";
import { computeCurrencyMetrics } from "@/utils/financial-metrics";
import { useAppTheme } from "@/theme/useAppTheme";

type AccountTabFilter = "all" | "bank" | "credit";

export default function AccountsScreen() {
  const { colors } = useAppTheme();
  const privacyMode = useThemeStore((s) => s.privacyMode);
  const fmt = (val: number, curr: Currency) =>
    privacyMode ? `${curr} ••••••` : formatCurrency(val, curr);

  const { data, isLoading, error, refetch } = useAccounts();
  const { data: goalsData } = useGoals();
  const { data: recurringData } = useRecurringExpenses();
  const [joinVisible, setJoinVisible] = useState(false);
  const [filter, setFilter] = useState<AccountTabFilter>("all");

  const accounts = data?.data ?? [];
  const goals = goalsData?.data ?? [];
  const recurringExpenses = recurringData?.data ?? [];

  const bankAccounts = accounts.filter((a) => a.type !== "credit");
  const creditCards = accounts.filter((a) => a.type === "credit");

  const allCurrencies = Array.from(
    new Set([
      ...accounts.map((a) => a.currency),
      ...goals.map((g) => g.currency),
    ]),
  );
  const displayCurrencies =
    allCurrencies.length > 0 ? allCurrencies : ["ARS" as const];

  const summaryByCurrency = displayCurrencies.map((curr) => {
    const m = computeCurrencyMetrics(curr, accounts, goals, recurringExpenses);
    return {
      currency: curr,
      available: m.available,
      realBalance: m.realBalance,
      savedInGoals: m.reservedGoals,
      debt: m.immediateDebt,
      futureInstallments: m.futureInstallmentsDebt,
      net: m.netWorth,
    };
  });

  const showCredit = filter === "all" || filter === "credit";
  const showBank = filter === "all" || filter === "bank";

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
      {/* ── Header ─────────────────────────────────────────── */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-3">
        <View>
          <Typography variant="h1">Cuentas</Typography>
          <Typography variant="caption" muted>
            {accounts.length}{" "}
            {accounts.length === 1 ? "producto activo" : "productos activos"}
          </Typography>
        </View>

        <View className="flex-row items-center gap-2">
          <PressableScale
            onPress={() => setJoinVisible(true)}
            haptic="selection"
            scaleTo={0.94}
            accessibilityLabel="Unirse a cuenta compartida con código"
            className="flex-row items-center gap-1.5 px-3 py-2 rounded-[12px] bg-surface-800 border border-surface-600/80"
            style={{ borderCurve: "continuous" }}
          >
            <MaterialCommunityIcons
              name="account-multiple-plus"
              size={16}
              color={colors.primary[600]}
            />
            <Typography className="text-xs font-semibold text-text-primary">
              Código
            </Typography>
          </PressableScale>

          <Button
            title="Nueva"
            size="sm"
            variant="secondary"
            onPress={() => router.push("/accounts/new")}
          />

          <PressableScale
            onPress={() => router.push("/transaction/new")}
            haptic="light"
            scaleTo={0.92}
            accessibilityLabel="Agregar movimiento"
            className="w-9 h-9 rounded-full bg-primary-600 items-center justify-center"
          >
            <MaterialCommunityIcons
              name="plus"
              size={20}
              color={colors.white}
            />
          </PressableScale>
        </View>
      </View>

      {/* ── Contenido ──────────────────────────────────────── */}
      {isLoading ? (
        <View className="px-5 pt-2">
          <ListSkeleton count={4} />
        </View>
      ) : error ? (
        <ErrorState
          title="Error al cargar cuentas"
          onRetry={() => refetch()}
        />
      ) : accounts.length === 0 ? (
        <EmptyState
          icon="wallet-plus-outline"
          title="Sin cuentas aún"
          description="Agrega tu primera cuenta bancaria, billetera o tarjeta de crédito para comenzar."
          actionLabel="Crear cuenta"
          onAction={() => router.push("/accounts/new")}
        />
      ) : (
        <ScrollView
          contentContainerClassName="px-5 pb-12 pt-1 gap-5"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Resumen por moneda ──────────────────────────────── */}
          {summaryByCurrency.map((item) => (
            <Card key={item.currency} variant="hero" padding="md" className="gap-3.5">
              <View className="flex-row items-center justify-between">
                <Typography variant="label" muted>
                  Patrimonio neto ({item.currency})
                </Typography>
                <Badge size="xs" variant="neutral" label={item.currency} />
              </View>

              <Typography
                variant="hero"
                numberOfLines={1}
                adjustsFontSizeToFit
                className={
                  item.net >= 0 ? "text-text-primary" : "text-danger-500"
                }
              >
                {fmt(item.net, item.currency)}
              </Typography>

              <View className="flex-row gap-2.5">
                <View
                  className="flex-1 bg-surface-700/60 p-3 rounded-[14px] gap-0.5"
                  style={{ borderCurve: "continuous" }}
                >
                  <Typography variant="caption" muted className="text-[11px]">
                    Disponible libre
                  </Typography>
                  <Typography
                    variant="numeric"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    className="text-[15px] text-success-600"
                  >
                    {fmt(item.available, item.currency)}
                  </Typography>
                  <Typography variant="caption" muted className="text-[10px]">
                    Real: {fmt(item.realBalance, item.currency)}
                  </Typography>
                </View>

                <View
                  className="flex-1 bg-surface-700/60 p-3 rounded-[14px] gap-0.5"
                  style={{ borderCurve: "continuous" }}
                >
                  <Typography variant="caption" muted className="text-[11px]">
                    Deuda inmediata
                  </Typography>
                  <Typography
                    variant="numeric"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    className="text-[15px] text-warning-600"
                  >
                    {fmt(item.debt, item.currency)}
                  </Typography>
                  {item.futureInstallments > 0 ? (
                    <Typography variant="caption" muted className="text-[10px]">
                      +{fmt(item.futureInstallments, item.currency)} cuotas
                    </Typography>
                  ) : (
                    <Typography variant="caption" muted className="text-[10px]">
                      Tarjetas y fijos
                    </Typography>
                  )}
                </View>
              </View>

              {item.savedInGoals > 0 && (
                <View className="flex-row items-center justify-between pt-2 border-t border-surface-600/60">
                  <View className="flex-row items-center gap-1.5">
                    <MaterialCommunityIcons
                      name="piggy-bank-outline"
                      size={15}
                      color={colors.primary[600]}
                    />
                    <Typography variant="caption" muted>
                      Reservado en metas
                    </Typography>
                  </View>
                  <Typography variant="numeric" className="text-xs text-primary-600">
                    +{fmt(item.savedInGoals, item.currency)}
                  </Typography>
                </View>
              )}
            </Card>
          ))}

          {/* ── Filtro segmentado cuando hay cuentas y tarjetas ─── */}
          {bankAccounts.length > 0 && creditCards.length > 0 && (
            <SegmentedControl
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: `Todas (${accounts.length})` },
                { value: "bank", label: `Cuentas (${bankAccounts.length})` },
                { value: "credit", label: `Tarjetas (${creditCards.length})` },
              ]}
            />
          )}

          {/* ── Tarjetas de Crédito ────────────────────────────── */}
          {showCredit && creditCards.length > 0 && (
            <View className="gap-3">
              <SectionHeader
                title="Tarjetas de crédito"
                subtitle={`${creditCards.length} ${creditCards.length === 1 ? "tarjeta" : "tarjetas"}`}
              />
              {creditCards.map((card) => (
                <AccountCard
                  key={card.id}
                  account={card}
                  onPress={() => router.push(`/accounts/${card.id}`)}
                />
              ))}
            </View>
          )}

          {/* ── Cuentas y Efectivo ─────────────────────────────── */}
          {showBank && bankAccounts.length > 0 && (
            <View className="gap-3">
              <SectionHeader
                title="Cuentas y efectivo"
                subtitle={`${bankAccounts.length} ${bankAccounts.length === 1 ? "cuenta" : "cuentas"}`}
              />
              {bankAccounts.map((acc) => (
                <AccountCard
                  key={acc.id}
                  account={acc}
                  onPress={() => router.push(`/accounts/${acc.id}`)}
                />
              ))}
            </View>
          )}
        </ScrollView>
      )}

      <JoinWithCodeModal
        visible={joinVisible}
        onClose={() => setJoinVisible(false)}
      />
    </SafeAreaView>
  );
}
