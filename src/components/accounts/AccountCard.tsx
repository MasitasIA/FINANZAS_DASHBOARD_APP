import { Pressable, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Card, Typography } from "@/components/ui";
import { useInstallments } from "@/hooks/useInstallments";
import { useThemeStore } from "@/store/theme.store";
import type { Account, IconName } from "@/types";
import { formatCurrency } from "@/utils/formatters";
import { calculateCreditCardMetrics } from "@/utils/money";

interface AccountCardProps {
  account: Account;
  onPress?: () => void;
}

const TYPE_LABELS: Record<string, string> = {
  checking: "Cuenta corriente",
  savings: "Caja de ahorro",
  cash: "Efectivo",
  investment: "Inversión",
  credit: "Tarjeta de crédito",
};

export function AccountCard({ account, onPress }: AccountCardProps) {
  const privacyMode = useThemeStore((s) => s.privacyMode);
  const fmt = (val: number) =>
    privacyMode
      ? `${account.currency} ••••••`
      : formatCurrency(val, account.currency);
  const isCredit = account.type === "credit";
  const { data: installmentsData } = useInstallments(undefined, {
    enabled: isCredit,
  });

  const futureFromInstallments = installmentsData?.data
    ? installmentsData.data
        .filter((i) => i.accountId === account.id && i.status === "active")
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
        }, 0)
    : undefined;

  const effectiveFutureInstallments =
    futureFromInstallments !== undefined
      ? futureFromInstallments
      : (account.futureInstallmentsDebt ?? 0);

  const {
    limit,
    currentDebt,
    creditBalance,
    futureInstallmentsDebt,
    availableLimit,
    usagePercent,
  } = calculateCreditCardMetrics(
    account.balance,
    account.creditLimit,
    effectiveFutureInstallments,
  );

  return (
    <Pressable onPress={onPress} className="active:scale-[0.98]">
      <Card className="gap-3">
        <View className="flex-row items-center gap-4">
          {/* Avatar */}
          <View
            className="w-12 h-12 rounded-2xl items-center justify-center"
            style={{ backgroundColor: account.color + "22" }}
          >
            <MaterialCommunityIcons
              name={(account.icon as IconName) || "bank"}
              size={24}
              color={account.color}
            />
          </View>

          {/* Info */}
          <View className="flex-1 min-w-0">
            <View className="flex-row items-center gap-2">
              <Typography variant="h3" className="shrink" numberOfLines={1}>
                {account.name}
              </Typography>
              {account.isShared && (
                <View className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-primary-500/15 shrink-0">
                  <MaterialCommunityIcons
                    name="account-multiple"
                    size={12}
                    color="#e23d28"
                  />
                  <Typography
                    variant="caption"
                    className="text-[10px] font-bold text-primary-500"
                  >
                    Compartida
                    {account.members && account.members.length > 1
                      ? ` (${account.members.length})`
                      : ""}
                  </Typography>
                </View>
              )}
            </View>
            <Typography variant="caption" className="mt-0.5" muted numberOfLines={1}>
              {TYPE_LABELS[account.type] ?? account.type}
            </Typography>
          </View>

          {/* Balance / Consumo */}
          <View className="items-end shrink-0 max-w-[55%]">
            <Typography
              variant="h3"
              numberOfLines={1}
              adjustsFontSizeToFit
              className={
                isCredit
                  ? creditBalance > 0
                    ? "text-success-500"
                    : currentDebt > 0
                      ? "text-warning-500"
                      : "text-text-primary"
                  : account.balance >= 0
                    ? "text-success-500"
                    : "text-danger-500"
              }
            >
              {isCredit
                ? creditBalance > 0
                  ? `+${fmt(creditBalance)}`
                  : fmt(currentDebt)
                : fmt(account.balance)}
            </Typography>
            <Typography variant="caption" muted>
              {isCredit
                ? creditBalance > 0
                  ? "Saldo a favor"
                  : "Consumo actual"
                : account.currency}
            </Typography>
          </View>
        </View>

        {/* Detalles específicos de Tarjeta de Crédito */}
        {isCredit && (
          <View className="pt-2 border-t border-surface-700/60 gap-2">
            {limit > 0 && (
              <>
                <View className="flex-row flex-wrap justify-between items-center gap-x-2 gap-y-1">
                  <Typography variant="caption" muted>
                    Disponible real:{" "}
                    <Typography variant="caption" className="font-semibold text-text-primary">
                      {fmt(availableLimit)}
                    </Typography>
                  </Typography>
                  <Typography variant="caption" muted>
                    Límite: {fmt(limit)}
                  </Typography>
                </View>

                {/* Progress bar de uso (incluye cuotas futuras - saldo a favor) */}
                <View className="h-2 bg-surface-700 rounded-full overflow-hidden">
                  <View
                    className={`h-full rounded-full ${
                      usagePercent > 85
                        ? "bg-danger-500"
                        : usagePercent > 50
                        ? "bg-warning-500"
                        : "bg-primary-500"
                    }`}
                    style={{ width: `${usagePercent}%` }}
                  />
                </View>
              </>
            )}

            {futureInstallmentsDebt > 0 && (
              <View className="flex-row items-center justify-between bg-surface-700/50 px-2.5 py-1.5 rounded-xl">
                <View className="flex-row items-center gap-1.5">
                  <MaterialCommunityIcons
                    name="credit-card-clock-outline"
                    size={13}
                    color="#f79009"
                  />
                  <Typography variant="caption" muted className="text-[11px]">
                    Cuotas futuras:{" "}
                    <Typography variant="caption" className="text-[11px] font-semibold text-text-primary">
                      {fmt(futureInstallmentsDebt)}
                    </Typography>
                  </Typography>
                </View>
                {limit > 0 && (
                  <Typography variant="caption" muted className="text-[11px] font-medium">
                    {usagePercent}% usado
                  </Typography>
                )}
              </View>
            )}

            {(account.closingDay || account.dueDay) && (
              <View className="flex-row items-center justify-between mt-0.5">
                {account.closingDay ? (
                  <Typography variant="caption" muted>
                    Cierre: día {account.closingDay}
                  </Typography>
                ) : (
                  <View />
                )}
                {account.dueDay && (
                  <Typography variant="caption" className="text-warning-400 font-medium">
                    Vence: día {account.dueDay}
                  </Typography>
                )}
              </View>
            )}
          </View>
        )}
      </Card>
    </Pressable>
  );
}
