import { View, type ViewProps } from "react-native";
import { useAppTheme } from "@/theme/useAppTheme";
import { getElevation } from "@/theme/tokens";

export type CardVariant =
  | "default"
  | "elevated"
  | "subtle"
  | "outline"
  | "income"
  | "expense"
  | "warning"
  | "hero";

interface CardProps extends ViewProps {
  /** Aplica borde visible (por defecto true en default/outline) */
  bordered?: boolean;
  /** Padding interno predefinido (escala 4pt) */
  padding?: "none" | "xs" | "sm" | "md" | "lg";
  /** Variante visual y semántica de superficie */
  variant?: CardVariant;
  /** Nivel de elevación sutil */
  elevation?: "none" | "card" | "raised";
}

const paddingStyles: Record<NonNullable<CardProps["padding"]>, string> = {
  none: "",
  xs: "p-2.5",
  sm: "p-3.5",
  md: "p-4",
  lg: "p-5",
};

const variantClasses: Record<CardVariant, string> = {
  default: "bg-surface-800 border-surface-600/80",
  elevated: "bg-surface-800 border-surface-600/60",
  subtle: "bg-surface-700/70 border-surface-600/40",
  outline: "bg-transparent border-surface-600",
  income: "bg-success-500/10 border-success-500/25",
  expense: "bg-danger-500/10 border-danger-500/25",
  warning: "bg-warning-500/10 border-warning-500/25",
  hero: "bg-surface-800 border-surface-600/90",
};

export function Card({
  bordered = true,
  padding = "md",
  variant = "default",
  elevation,
  className = "",
  style,
  children,
  ...props
}: CardProps) {
  const { isDark } = useAppTheme();

  const resolvedElevation =
    elevation ??
    (variant === "elevated" || variant === "hero"
      ? "raised"
      : variant === "default"
        ? "card"
        : "none");

  const elevationStyle = getElevation(resolvedElevation, isDark);

  return (
    <View
      className={`
        rounded-[20px]
        ${bordered ? "border" : ""}
        ${variantClasses[variant]}
        ${paddingStyles[padding]}
        ${className}
      `}
      style={[
        { borderCurve: "continuous" },
        elevationStyle,
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}
