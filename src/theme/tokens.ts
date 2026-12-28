import { Platform, type TextStyle, type ViewStyle } from "react-native";

/**
 * Tokens de diseño de UNPO Finanzas.
 * Escala de 4pt, radios continuos estilo Apple, elevaciones sutiles y tiempos de animación.
 */

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  section: 28,
} as const;

export const radius = {
  xs: 8,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  xxl: 26,
  full: 9999,
} as const;

export const motion = {
  press: 120,
  fast: 160,
  base: 240,
  slow: 360,
  springSnappy: { duration: 300, dampingRatio: 1 },
  springSheet: { duration: 320, dampingRatio: 0.85 },
  springGentle: { duration: 400, dampingRatio: 0.9 },
} as const;

/** Alinea columnas de cifras monetarias sin saltos horizontales. */
export const tabularNums: TextStyle = {
  fontVariant: ["tabular-nums"],
};

/**
 * Sombras sutiles por nivel de elevación (compatibles con iOS, Android y Web).
 * Evita sombras exageradas: en dark mode la profundidad viene del contraste de superficie + borde hairline.
 */
export function getElevation(
  level: "none" | "card" | "raised" | "floating" | "modal",
  isDark: boolean,
): ViewStyle {
  if (level === "none") return {};

  if (Platform.OS === "web") {
    const webShadows: Record<Exclude<typeof level, "none">, string> = isDark
      ? {
          card: "0 1px 2px rgba(0,0,0,0.28)",
          raised: "0 4px 16px rgba(0,0,0,0.40)",
          floating: "0 8px 24px rgba(0,0,0,0.52)",
          modal: "0 16px 40px rgba(0,0,0,0.65)",
        }
      : {
          card: "0 1px 3px rgba(17,17,20,0.04), 0 1px 2px rgba(17,17,20,0.02)",
          raised: "0 4px 14px rgba(17,17,20,0.06), 0 1px 3px rgba(17,17,20,0.03)",
          floating: "0 10px 26px rgba(17,17,20,0.12), 0 2px 6px rgba(17,17,20,0.06)",
          modal: "0 20px 44px rgba(17,17,20,0.18)",
        };
    return { boxShadow: webShadows[level] } as ViewStyle;
  }

  if (isDark) {
    switch (level) {
      case "card":
        return {};
      case "raised":
        return {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.28,
          shadowRadius: 8,
          elevation: 3,
        };
      case "floating":
        return {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.38,
          shadowRadius: 14,
          elevation: 6,
        };
      case "modal":
        return {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 12 },
          shadowOpacity: 0.5,
          shadowRadius: 24,
          elevation: 12,
        };
    }
  }

  switch (level) {
    case "card":
      return {
        shadowColor: "#111114",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
        elevation: 1,
      };
    case "raised":
      return {
        shadowColor: "#111114",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.07,
        shadowRadius: 12,
        elevation: 3,
      };
    case "floating":
      return {
        shadowColor: "#111114",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 18,
        elevation: 6,
      };
    case "modal":
      return {
        shadowColor: "#111114",
        shadowOffset: { width: 0, height: 16 },
        shadowOpacity: 0.16,
        shadowRadius: 28,
        elevation: 12,
      };
  }
}
