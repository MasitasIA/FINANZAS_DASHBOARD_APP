import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useAppTheme } from "@/theme/useAppTheme";
import { hapticLight, hapticMedium } from "@/lib/haptics";
import { Typography } from "./Typography";

export type ButtonVariant = "primary" | "secondary" | "soft" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends Omit<PressableProps, "style"> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  haptic?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: "bg-primary-600 active:opacity-85 active:scale-[0.97]",
  secondary:
    "bg-surface-700 border border-surface-600/80 active:bg-surface-600 active:scale-[0.97]",
  soft: "bg-primary-500/12 border border-primary-500/20 active:opacity-80 active:scale-[0.97]",
  ghost: "bg-transparent active:bg-surface-700 active:scale-[0.97]",
  danger: "bg-danger-600 active:opacity-85 active:scale-[0.97]",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "px-3.5 py-2 rounded-[12px] gap-1.5 min-h-[36px]",
  md: "px-4 py-3 rounded-[14px] gap-2 min-h-[46px]",
  lg: "px-6 py-3.5 rounded-[16px] gap-2 min-h-[52px]",
};

const labelSizes: Record<ButtonSize, string> = {
  sm: "text-[13px] font-semibold",
  md: "text-[15px] font-semibold",
  lg: "text-[16px] font-semibold",
};

const labelColors: Record<ButtonVariant, string> = {
  primary: "text-white",
  secondary: "text-text-primary",
  soft: "text-primary-600",
  ghost: "text-text-primary",
  danger: "text-white",
};

export function Button({
  title,
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  haptic = true,
  className = "",
  style,
  disabled,
  onPress,
  ...props
}: ButtonProps) {
  const { colors } = useAppTheme();
  const isDisabled = disabled || loading;

  const spinnerColor =
    variant === "primary" || variant === "danger"
      ? colors.white
      : variant === "soft"
        ? colors.primary[600]
        : colors.text.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      onPress={(e) => {
        if (haptic) {
          if (variant === "danger") hapticMedium();
          else hapticLight();
        }
        onPress?.(e);
      }}
      className={`
        flex-row items-center justify-center
        ${variantStyles[variant]}
        ${sizeStyles[size]}
        ${isDisabled ? "opacity-45" : ""}
        ${className}
      `}
      style={[{ borderCurve: "continuous" }, style]}
      {...props}
    >
      {loading ? (
        <ActivityIndicator size="small" color={spinnerColor} />
      ) : (
        <>
          {icon}
          <Typography
            className={`${labelColors[variant]} ${labelSizes[size]} text-center`}
          >
            {title}
          </Typography>
        </>
      )}
    </Pressable>
  );
}
