import { View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  AnimatedProgressBar,
  Badge,
  Card,
  PressableScale,
  Typography,
} from "@/components/ui";
import { useThemeStore } from "@/store/theme.store";
import type { IconName, SavingsGoal } from "@/types";
import { formatCurrency, parseSafeDate } from "@/utils/formatters";

interface GoalCardProps {
  goal: SavingsGoal;
  onPress?: () => void;
}

export function GoalCard({ goal, onPress }: GoalCardProps) {
  const privacyMode = useThemeStore((s) => s.privacyMode);
  const fmt = (val: number) =>
    privacyMode
      ? `${goal.currency} ••••••`
      : formatCurrency(val, goal.currency);

  const progress =
    goal.targetAmount > 0
      ? Math.min(Math.max((goal.currentAmount / goal.targetAmount) * 100, 0), 100)
      : 0;
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
  const isCompleted = progress >= 100;

  return (
    <PressableScale onPress={onPress} haptic="light" scaleTo={0.98}>
      <Card padding="md" className="gap-3">
        {/* Header */}
        <View className="flex-row items-center gap-3">
          <View
            className="w-11 h-11 rounded-[14px] items-center justify-center shrink-0"
            style={{
              backgroundColor: `${goal.color}1C`,
              borderCurve: "continuous",
            }}
          >
            <MaterialCommunityIcons
              name={(goal.icon as IconName) || "piggy-bank"}
              size={21}
              color={goal.color}
            />
          </View>

          <View className="flex-1 min-w-0">
            <View className="flex-row items-center gap-1.5">
              <Typography variant="h3" className="shrink" numberOfLines={1}>
                {goal.name}
              </Typography>
              {goal.isShared && (
                <Badge
                  size="xs"
                  variant="primary"
                  icon="account-multiple"
                  label={
                    goal.members && goal.members.length > 1
                      ? `${goal.members.length}`
                      : "Compartida"
                  }
                />
              )}
            </View>
            <View className="flex-row items-center gap-1.5 mt-0.5">
              {goal.deadline ? (
                <Typography variant="caption" muted>
                  Objetivo{" "}
                  {parseSafeDate(goal.deadline).toLocaleDateString("es-AR", {
                    month: "short",
                    year: "numeric",
                  })}
                </Typography>
              ) : (
                <Typography variant="caption" muted>
                  Meta de ahorro · {goal.currency}
                </Typography>
              )}
            </View>
          </View>

          <View className="items-end shrink-0">
            {isCompleted ? (
              <Badge size="sm" variant="success" icon="check" label="100%" />
            ) : (
              <Typography
                variant="numeric"
                className="text-[16px]"
                style={{ color: goal.color }}
              >
                {Math.round(progress)}%
              </Typography>
            )}
          </View>
        </View>

        {/* Barra de progreso animada */}
        <AnimatedProgressBar progress={progress} color={goal.color} height={7} />

        {/* Montos */}
        <View className="flex-row items-center justify-between gap-2">
          <View>
            <Typography variant="numeric" className="text-[13px]">
              {fmt(goal.currentAmount)}
            </Typography>
            <Typography variant="caption" muted className="text-[11px]">
              ahorrados
            </Typography>
          </View>
          <View className="items-end">
            <Typography variant="caption" muted className="text-[11px]">
              {isCompleted ? "Objetivo alcanzado" : `Faltan ${fmt(remaining)}`}
            </Typography>
            <Typography variant="caption" className="text-[11px] font-semibold">
              Meta: {fmt(goal.targetAmount)}
            </Typography>
          </View>
        </View>
      </Card>
    </PressableScale>
  );
}
