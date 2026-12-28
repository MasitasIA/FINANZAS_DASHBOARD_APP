import { Pressable, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "@/theme/useAppTheme";
import { getElevation } from "@/theme/tokens";
import { hapticSelection } from "@/lib/haptics";
import { Typography } from "./Typography";
import type { IconName } from "@/types";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = "md",
  className = "",
}: SegmentedControlProps<T>) {
  const { colors, isDark } = useAppTheme();

  return (
    <View
      className={`flex-row items-center bg-surface-700/85 p-1 rounded-[14px] border border-surface-600/50 ${className}`}
      style={{ borderCurve: "continuous" }}
      accessibilityRole="tablist"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) {
                hapticSelection();
                onChange(opt.value);
              }
            }}
            className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-[10px] ${
              size === "sm" ? "py-1.5 px-2" : "py-2 px-3"
            } ${active ? "bg-surface-800" : "bg-transparent active:opacity-70"}`}
            style={[
              { borderCurve: "continuous" },
              active ? getElevation("card", isDark) : undefined,
            ]}
          >
            {opt.icon && (
              <MaterialCommunityIcons
                name={opt.icon}
                size={size === "sm" ? 13 : 15}
                color={active ? colors.primary[600] : colors.text.muted}
              />
            )}
            <Typography
              className={`${size === "sm" ? "text-[11px]" : "text-[12px]"} text-center ${
                active
                  ? "font-semibold text-text-primary"
                  : "font-medium text-text-secondary"
              }`}
            >
              {opt.label}
            </Typography>
          </Pressable>
        );
      })}
    </View>
  );
}
