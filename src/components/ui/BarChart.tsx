import { useState } from "react";
import { Pressable, View } from "react-native";
import { useAppTheme } from "@/theme/useAppTheme";
import { hapticSelection } from "@/lib/haptics";
import { formatCurrency } from "@/utils/formatters";
import type { Currency } from "@/types";
import { Typography } from "./Typography";

export interface BarChartItem {
  label: string;
  income: number;
  expense: number;
}

interface BarChartProps {
  data: BarChartItem[];
  height?: number;
  currency?: Currency;
  privacyMode?: boolean;
}

export function BarChart({
  data,
  height = 148,
  currency = "ARS",
  privacyMode = false,
}: BarChartProps) {
  const { colors } = useAppTheme();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <View className="items-center justify-center py-6">
        <Typography variant="caption" muted>
          Sin datos para comparar
        </Typography>
      </View>
    );
  }

  const maxVal = Math.max(
    ...data.flatMap((d) => [d.income, d.expense]),
    1,
  );

  const activeIdx = selectedIdx ?? data.length - 1;
  const active = data[activeIdx];
  const fmt = (val: number) =>
    privacyMode ? `${currency} ••••••` : formatCurrency(val, currency);

  return (
    <View className="w-full gap-3">
      {/* Tooltip de período seleccionado */}
      {active && (
        <View className="flex-row items-center justify-between bg-surface-700/60 px-3 py-2 rounded-[12px]">
          <Typography className="text-xs font-semibold text-text-primary">
            {active.label}
          </Typography>
          <View className="flex-row items-center gap-3">
            <View className="flex-row items-center gap-1.5">
              <View
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: colors.success[500] }}
              />
              <Typography variant="numeric" className="text-xs text-success-600">
                {fmt(active.income)}
              </Typography>
            </View>
            <View className="flex-row items-center gap-1.5">
              <View
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: colors.danger[500] }}
              />
              <Typography variant="numeric" className="text-xs text-danger-600">
                {fmt(active.expense)}
              </Typography>
            </View>
          </View>
        </View>
      )}

      {/* Barras agrupadas */}
      <View
        style={{ height }}
        className="flex-row items-end justify-between gap-1.5 pt-2"
      >
        {data.map((item, idx) => {
          const isSelected = idx === activeIdx;
          const incH = Math.max(
            item.income > 0 ? 4 : 0,
            Math.round((item.income / maxVal) * (height - 28)),
          );
          const expH = Math.max(
            item.expense > 0 ? 4 : 0,
            Math.round((item.expense / maxVal) * (height - 28)),
          );

          return (
            <Pressable
              key={`${item.label}-${idx}`}
              onPress={() => {
                hapticSelection();
                setSelectedIdx(idx);
              }}
              className="flex-1 items-center gap-1.5"
            >
              <View
                className="flex-row items-end justify-center gap-1 w-full"
                style={{ height: height - 26 }}
              >
                <View
                  style={{
                    height: incH,
                    width: data.length > 8 ? 6 : 10,
                    backgroundColor: colors.success[500],
                    opacity: isSelected ? 1 : 0.45,
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                  }}
                />
                <View
                  style={{
                    height: expH,
                    width: data.length > 8 ? 6 : 10,
                    backgroundColor: colors.danger[500],
                    opacity: isSelected ? 1 : 0.45,
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                  }}
                />
              </View>
              <Typography
                className={`text-[10px] ${
                  isSelected
                    ? "font-bold text-primary-600"
                    : "font-medium text-text-muted"
                }`}
                numberOfLines={1}
              >
                {item.label}
              </Typography>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
