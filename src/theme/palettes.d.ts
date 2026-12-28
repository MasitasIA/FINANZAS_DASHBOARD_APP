export type AccentThemeId =
  | "crimson"
  | "ocean"
  | "emerald"
  | "violet"
  | "amber"
  | "rose";

export type PrimaryScale = Record<
  50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900,
  string
>;

export type SurfaceScale = Record<500 | 600 | 700 | 800 | 900, string>;

export interface AccentPaletteDef {
  id: AccentThemeId;
  label: string;
  preview: string;
  lightSurfacePreview: string;
  darkSurfacePreview: string;
  light: PrimaryScale;
  dark: PrimaryScale;
  surfaceLight: SurfaceScale;
  surfaceDark: SurfaceScale;
  textLight: { primary: string; secondary: string; muted: string };
  textDark: { primary: string; secondary: string; muted: string };
}

export type ThemeColors = {
  primary: PrimaryScale;
  success: Record<50 | 400 | 500 | 600, string>;
  danger: Record<50 | 400 | 500 | 600, string>;
  warning: Record<50 | 400 | 500 | 600, string>;
  info: Record<50 | 400 | 500 | 600, string>;
  surface: SurfaceScale;
  text: { primary: string; secondary: string; muted: string };
  accent: {
    cyan: string;
    purple: string;
    pink: string;
    indigo: string;
    violet: string;
    slate: string;
  };
  white: string;
  black: string;
};

export const lightColors: ThemeColors;
export const darkColors: ThemeColors;
export const palettes: { light: ThemeColors; dark: ThemeColors };
export const accentPalettes: Record<AccentThemeId, AccentPaletteDef>;
export function getThemePalette(
  mode?: "light" | "dark",
  accent?: AccentThemeId,
): ThemeColors;
export function getThemeVars(
  mode?: "light" | "dark",
  accent?: AccentThemeId,
): Record<string, string>;
/** Variables CSS (`--color-*` → "r g b") para cada tema. */
export const themeVars: {
  light: Record<string, string>;
  dark: Record<string, string>;
};
export function buildTailwindColors(): Record<string, unknown>;
export const accountColors: string[];
