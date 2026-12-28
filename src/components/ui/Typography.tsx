import { Platform, Text, type TextProps } from "react-native";
import { tabularNums } from "@/theme/tokens";

export type TypographyVariant =
  | "display"
  | "hero"
  | "h1"
  | "h2"
  | "h3"
  | "body"
  | "caption"
  | "label"
  | "numeric";

interface TypographyProps extends TextProps {
  variant?: TypographyVariant;
  muted?: boolean;
  /** Fuerza dígitos tabulares alineados (activo por defecto en display, hero y numeric). */
  tabular?: boolean;
}

const variantClasses: Record<TypographyVariant, string> = {
  display: "text-[34px] leading-[40px] font-bold tracking-tight text-text-primary",
  hero: "text-[26px] leading-[32px] font-bold tracking-tight text-text-primary",
  h1: "text-[22px] leading-[28px] font-bold tracking-tight text-text-primary",
  h2: "text-[18px] leading-[24px] font-semibold tracking-tight text-text-primary",
  h3: "text-[15px] leading-[20px] font-semibold text-text-primary",
  body: "text-[14px] leading-[20px] font-sans text-text-primary",
  caption: "text-[12px] leading-[16px] font-sans text-text-secondary",
  label:
    "text-[11px] leading-[14px] font-semibold tracking-wider text-text-secondary uppercase",
  numeric: "text-[15px] leading-[20px] font-bold text-text-primary",
};

const TABULAR_BY_DEFAULT = new Set<TypographyVariant>([
  "display",
  "hero",
  "numeric",
]);

export function Typography({
  variant = "body",
  muted = false,
  tabular,
  className = "",
  style,
  numberOfLines,
  adjustsFontSizeToFit,
  minimumFontScale,
  ...props
}: TypographyProps) {
  const useTabular = tabular ?? TABULAR_BY_DEFAULT.has(variant);

  // Evita truncar textos con "...": solo conserva numberOfLines en nativo cuando
  // adjustsFontSizeToFit achica la fuente para que entre completa sin elipsis.
  const allowFitOnSingleLine =
    Boolean(adjustsFontSizeToFit) && Platform.OS !== "web";

  return (
    <Text
      className={`${variantClasses[variant]} ${muted ? "text-text-muted" : ""} ${className}`}
      style={useTabular ? [tabularNums, style] : style}
      numberOfLines={allowFitOnSingleLine ? numberOfLines : undefined}
      adjustsFontSizeToFit={allowFitOnSingleLine ? true : undefined}
      minimumFontScale={
        allowFitOnSingleLine ? (minimumFontScale ?? 0.6) : undefined
      }
      {...props}
    />
  );
}
