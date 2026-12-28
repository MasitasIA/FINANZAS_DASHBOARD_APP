import { View, type ViewProps } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "@/theme/useAppTheme";
import { Typography } from "./Typography";
import type { IconName } from "@/types";

export type BadgeVariant =
  | "neutral"
  | "primary"
  | "success"
  | "danger"
  | "warning"
  | "info";

interface BadgeProps extends ViewProps {
  label: string;
  variant?: BadgeVariant;
  icon?: IconName;
  dot?: boolean;
  size?: "xs" | "sm";
}

const containerStyles: Record<BadgeVariant, string> = {
  neutral: "bg-surface-700 border-surface-600/60",
  primary: "bg-primary-500/12 border-primary-500/25",
  success: "bg-success-500/12 border-success-500/25",
  danger: "bg-danger-500/12 border-danger-500/25",
  warning: "bg-warning-500/12 border-warning-500/25",
  info: "bg-info-500/12 border-info-500/25",
};

const textStyles: Record<BadgeVariant, string> = {
  neutral: "text-text-secondary",
  primary: "text-primary-600",
  success: "text-success-600",
  danger: "text-danger-600",
  warning: "text-warning-600",
  info: "text-info-600",
};

export function Badge({
  label,
  variant = "neutral",
  icon,
  dot = false,
  size = "sm",
  className = "",
  ...props
}: BadgeProps) {
  const { colors } = useAppTheme();

  const iconColorMap: Record<BadgeVariant, string> = {
    neutral: colors.text.secondary,
    primary: colors.primary[600],
    success: colors.success[600],
    danger: colors.danger[600],
    warning: colors.warning[600],
    info: colors.info[600],
  };

  return (
    <View
      className={`flex-row items-center rounded-full border self-start ${
        size === "xs" ? "px-2 py-0.5 gap-1" : "px-2.5 py-1 gap-1.5"
      } ${containerStyles[variant]} ${className}`}
      {...props}
    >
      {dot && (
        <View
          className="w-1.5 h-1.5 rounded-full"
          style={{ backgroundColor: iconColorMap[variant] }}
        />
      )}
      {icon && (
        <MaterialCommunityIcons
          name={icon}
          size={size === "xs" ? 11 : 12}
          color={iconColorMap[variant]}
        />
      )}
      <Typography
        className={`${size === "xs" ? "text-[10px]" : "text-[11px]"} font-semibold ${textStyles[variant]}`}
      >
        {label}
      </Typography>
    </View>
  );
}
