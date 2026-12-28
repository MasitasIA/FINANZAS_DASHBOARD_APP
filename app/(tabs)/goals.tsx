import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  AnimatedProgressBar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ListSkeleton,
  PressableScale,
  Typography,
} from "@/components/ui";
import { GoalCard } from "@/components/goals/GoalCard";
import { JoinWithCodeModal } from "@/components/shared/ShareModals";
import { useGoals } from "@/hooks/useGoals";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/store/theme.store";
import { formatCurrency } from "@/utils/formatters";
import type { Currency } from "@/types";

export default function GoalsScreen() {
  const { colors } = useAppTheme();
  const toggleSidebar = useThemeStore((s) => s.toggleSidebar);
  const privacyMode = useThemeStore((s) => s.privacyMode);
  const { data, isLoading, error, refetch } = useGoals();
  const [joinVisible, setJoinVisible] = useState(false);

  const goals = useMemo(() => data?.data ?? [], [data?.data]);
  const active = useMemo(() => goals.filter((g) => g.status === "active"), [goals]);
  const paused = useMemo(() => goals.filter((g) => g.status === "paused"), [goals]);
  const completed = useMemo(
    () => goals.filter((g) => g.status === "completed"),
    [goals],
  );

  // Resumen consolidado en moneda principal
  const summary = useMemo(() => {
    const primaryCurr: Currency = active[0]?.currency ?? goals[0]?.currency ?? "ARS";
    const sameCurr = active.filter((g) => g.currency === primaryCurr);
    const saved = sameCurr.reduce((acc, g) => acc + g.currentAmount, 0);
    const target = sameCurr.reduce((acc, g) => acc + g.targetAmount, 0);
    const pct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
    return { currency: primaryCurr, saved, target, pct };
  }, [active, goals]);

  const fmt = (val: number) =>
    privacyMode
      ? `${summary.currency} ••••••`
      : formatCurrency(val, summary.currency);

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-surface-900">
      {/* ── Header ─────────────────────────────────────────── */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-3">
        <View className="flex-row items-center gap-3">
          <PressableScale
            onPress={toggleSidebar}
            haptic="light"
            scaleTo={0.94}
            className="w-10 h-10 rounded-[13px] bg-surface-800 border border-surface-600/80 items-center justify-center"
            style={{ borderCurve: "continuous" }}
            accessibilityLabel="Abrir menú lateral"
          >
            <MaterialCommunityIcons
              name="menu"
              size={20}
              color={colors.text.primary}
            />
          </PressableScale>
          <View>
            <Typography variant="h1">Metas</Typography>
            <Typography variant="caption" muted>
              {active.length} {active.length === 1 ? "activa" : "activas"}
              {completed.length > 0 ? ` · ${completed.length} logradas` : ""}
            </Typography>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          <PressableScale
            onPress={() => setJoinVisible(true)}
            haptic="selection"
            scaleTo={0.94}
            accessibilityLabel="Unirse a meta compartida con código"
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
            onPress={() => router.push("/goals/new")}
          />
        </View>
      </View>

      {isLoading ? (
        <View className="px-5 pt-2">
          <ListSkeleton count={4} />
        </View>
      ) : error ? (
        <ErrorState title="Error al cargar metas" onRetry={() => refetch()} />
      ) : (
        <FlatList
          data={[
            ...(active.length > 0
              ? [{ id: "__active", _section: true, label: `Activas (${active.length})` }]
              : []),
            ...active,
            ...(paused.length > 0
              ? [{ id: "__paused", _section: true, label: `Pausadas (${paused.length})` }]
              : []),
            ...paused,
            ...(completed.length > 0
              ? [
                  {
                    id: "__completed",
                    _section: true,
                    label: `Completadas (${completed.length})`,
                  },
                ]
              : []),
            ...completed,
          ]}
          keyExtractor={(item: any) => item.id}
          contentContainerClassName="px-5 pb-10 pt-1 gap-3"
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            active.length > 0 ? (
              <Card variant="hero" padding="md" className="gap-3 mb-1">
                <View className="flex-row items-center justify-between">
                  <Typography variant="label" muted>
                    Ahorro reservado ({summary.currency})
                  </Typography>
                  <Badge
                    size="xs"
                    variant="primary"
                    label={`${summary.pct}% global`}
                  />
                </View>
                <View className="flex-row items-baseline justify-between gap-2">
                  <Typography variant="hero" numberOfLines={1} adjustsFontSizeToFit>
                    {fmt(summary.saved)}
                  </Typography>
                  <Typography variant="caption" muted>
                    de {fmt(summary.target)}
                  </Typography>
                </View>
                <AnimatedProgressBar
                  progress={summary.pct}
                  color={colors.primary[500]}
                  height={7}
                />
              </Card>
            ) : undefined
          }
          renderItem={({ item }: { item: any }) => {
            if (item._section) {
              return (
                <Typography variant="label" muted className="mt-3 mb-0.5">
                  {item.label}
                </Typography>
              );
            }
            return (
              <GoalCard
                goal={item}
                onPress={() => router.push(`/goals/${item.id}`)}
              />
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="piggy-bank-outline"
              title="Sin metas aún"
              description="Crea una meta de ahorro para reservar fondos y hacer seguimiento de tu progreso."
              actionLabel="Crear primera meta"
              onAction={() => router.push("/goals/new")}
            />
          }
        />
      )}

      <JoinWithCodeModal
        visible={joinVisible}
        onClose={() => setJoinVisible(false)}
      />
    </SafeAreaView>
  );
}
