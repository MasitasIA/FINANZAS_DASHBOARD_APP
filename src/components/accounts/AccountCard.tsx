import { View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  AnimatedProgressBar,
  Badge,
  Card,
  PressableScale,
  Typography,
} from "@/components/ui";
import { useInstallments } from "@/hooks/useInstallments";
import { useThemeStore } from "@/store/theme.store";
import { useAppTheme } from "@/theme/useAppTheme";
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
  const { colors } = useAppTheme();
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

  const usageColor =
    usagePercent > 85
      ? colors.danger[500]
      : usagePercent > 55
        ? colors.warning[500]
        : account.color || colors.primary[500];

  return (
    <PressableScale onPress={onPress} haptic="light" scaleTo={0.98}>
      <Card
        padding="md"
        className="gap-3 overflow-hidden"
        style={{
          borderLeftWidth: isCredit ? 3.5 : 1,
          borderLeftColor: isCredit ? account.color : undefined,
        }}
      >
        <View className="flex-row items-center gap-3.5">
          {/* Icono de entidad / cuenta */}
          <View
            className="w-11 h-11 rounded-[14px] items-center justify-center shrink-0"
            style={{
              backgroundColor: `${account.color}1C`,
              borderCurve: "continuous",
            }}
          >
            <MaterialCommunityIcons
              name={(account.icon as IconName) || "bank"}
              size={22}
              color={account.color}
            />
          </View>

          {/* Nombre, tipo y moneda */}
          <View className="flex-1 min-w-0">
            <View className="flex-row items-center gap-1.5">
              <Typography variant="h3" className="shrink" numberOfLines={1}>
                {account.name}
              </Typography>
              {account.isShared && (
                <Badge
                  size="xs"
                  variant="primary"
                  icon="account-multiple"
                  label={
                    account.members && account.members.length > 1
                      ? `${account.members.length}`
                      : "Compartida"
                  }
                />
              )}
            </View>
            <View className="flex-row items-center gap-1.5 mt-0.5">
              <Typography variant="caption" muted numberOfLines={1}>
                {TYPE_LABELS[account.type] ?? account.type}
              </Typography>
              <Typography variant="caption" muted>
                ·
              </Typography>
              <Typography variant="caption" muted className="font-semibold">
                {account.currency}
              </Typography>
            </View>
          </View>

          {/* Saldo destacado */}
          <View className="items-end shrink-0 max-w-[46%]">
            <Typography
              variant="numeric"
              numberOfLines={1}
              adjustsFontSizeToFit
              className={`text-[16px] ${
                isCredit
                  ? creditBalance > 0
                    ? "text-success-600"
                    : currentDebt > 0
                      ? "text-warning-600"
                      : "text-text-primary"
                  : account.balance >= 0
                    ? "text-text-primary"
                    : "text-danger-500"
              }`}
            >
              {isCredit
                ? creditBalance > 0
                  ? `+${fmt(creditBalance)}`
                  : fmt(currentDebt)
                : fmt(account.balance)}
            </Typography>
            <Typography variant="caption" muted className="text-[11px] mt-0.5">
              {isCredit
                ? creditBalance > 0
                  ? "Saldo a favor"
                  : "Consumo actual"
                : "Disponible"}
            </Typography>
          </View>
        </View>

        {/* Detalles específicos de Tarjeta de Crédito */}
        {isCredit && (
          <View className="pt-3 border-t border-surface-600/60 gap-2.5">
            {limit > 0 && (
              <View className="gap-1.5">
                <View className="flex-row items-center justify-between gap-2">
                  <Typography variant="caption" muted>
                    Disponible{" "}
                    <Typography
                      variant="numeric"
                      className="text-[12px] text-text-primary"
                    >
                      {fmt(availableLimit)}
                    </Typography>
                  </Typography>
                  <Typography variant="caption" muted className="text-[11px]">
                    {usagePercent}% de {fmt(limit)}
                  </Typography>
                </View>

                <AnimatedProgressBar
                  progress={usagePercent}
                  color={usageColor}
                  height={6}
                />
              </View>
            )}

            <View className="flex-row flex-wrap items-center justify-between gap-2">
              {futureInstallmentsDebt > 0 ? (
                <View className="flex-row items-center gap-1.5 bg-surface-700/75 px-2.5 py-1 rounded-[10px]">
                  <MaterialCommunityIcons
                    name="credit-card-clock-outline"
                    size={13}
                    color={colors.warning[500]}
                  />
                  <Typography variant="caption" muted className="text-[11px]">
                    Cuotas:{" "}
                    <Typography
                      variant="numeric"
                      className="text-[11px] text-text-primary"
                    >
                      {fmt(futureInstallmentsDebt)}
                    </Typography>
                  </Typography>
                </View>
              ) : (
                <View />
              )}

              {(account.closingDay || account.dueDay) && (
                <View className="flex-row items-center gap-2.5">
                  {account.closingDay ? (
                    <Typography variant="caption" muted className="text-[11px]">
                      Cierre {account.closingDay}
                    </Typography>
                  ) : null}
                  {account.dueDay ? (
                    <Badge
                      size="xs"
                      variant="warning"
                      label={`Vence día ${account.dueDay}`}
                    />
                  ) : null}
                </View>
              )}
            </View>
          </View>
        )}
      </Card>
    </PressableScale>
  );
}
