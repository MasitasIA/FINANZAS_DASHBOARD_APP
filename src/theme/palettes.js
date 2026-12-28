/**
 * Fuente única de verdad de los colores de UNPO Finanzas (modo claro, oscuro y 6 paletas completas).
 *
 * Dirección visual: superficies neutras y limpias (estilo Apple/Linear) con acentos precisos,
 * alto contraste WCAG y colores semánticos consistentes para ingresos, gastos, deudas y alertas.
 *
 * ⚠️ Es JS (CommonJS) a propósito: Tailwind lo carga desde Node.
 */

const accentPalettes = {
  crimson: {
    id: "crimson",
    label: "Bermellón UNPO",
    preview: "#C8102E",
    lightSurfacePreview: "#F6F6F8",
    darkSurfacePreview: "#141418",
    light: {
      50: "#FFF1F3",
      100: "#FFE0E5",
      200: "#FFC2CC",
      300: "#FF94A6",
      400: "#F4536E",
      500: "#E11D38",
      600: "#C8102E",
      700: "#A50D26",
      800: "#880F24",
      900: "#6E1020",
    },
    dark: {
      50: "#261015",
      100: "#36141C",
      200: "#4D1B27",
      300: "#732538",
      400: "#FB6A81",
      500: "#F43F5E",
      600: "#E11D38",
      700: "#FF8599",
      800: "#FFB0BD",
      900: "#FFD6DD",
    },
    surfaceLight: {
      900: "#F6F6F8", // Canvas principal neutro ultra-limpio
      800: "#FFFFFF", // Cards elevadas: blanco puro
      700: "#EFEFF2", // Inputs, chips, controles secundarios
      600: "#E3E3E8", // Divisores y hairlines sutiles
      500: "#CFCFD8", // Bordes destacados
    },
    surfaceDark: {
      900: "#0B0B0E", // Canvas principal: obsidiana profunda
      800: "#141419", // Cards elevadas: grafito refinado
      700: "#1E1E26", // Inputs y chips
      600: "#2B2B36", // Divisores y bordes sutiles
      500: "#3D3D4C", // Bordes destacados
    },
    textLight: {
      primary: "#111114",
      secondary: "#5B5B66",
      muted: "#8C8C99",
    },
    textDark: {
      primary: "#F5F5F7",
      secondary: "#A1A1AE",
      muted: "#71717E",
    },
  },
  ocean: {
    id: "ocean",
    label: "Océano Azul",
    preview: "#2563EB",
    lightSurfacePreview: "#F4F7FB",
    darkSurfacePreview: "#101726",
    light: {
      50: "#EFF6FF",
      100: "#DBEAFE",
      200: "#BFDBFE",
      300: "#93C5FD",
      400: "#60A5FA",
      500: "#3B82F6",
      600: "#2563EB",
      700: "#1D4ED8",
      800: "#1E40AF",
      900: "#1E3A8A",
    },
    dark: {
      50: "#0F1A33",
      100: "#16254A",
      200: "#1E3366",
      300: "#26468F",
      400: "#60A5FA",
      500: "#3B82F6",
      600: "#3B82F6",
      700: "#93C5FD",
      800: "#BFDBFE",
      900: "#DBEAFE",
    },
    surfaceLight: {
      900: "#F4F7FB",
      800: "#FFFFFF",
      700: "#E9EFF7",
      600: "#D8E2F0",
      500: "#BFD0E6",
    },
    surfaceDark: {
      900: "#090E1A",
      800: "#101726",
      700: "#182238",
      600: "#253352",
      500: "#354870",
    },
    textLight: {
      primary: "#0F172A",
      secondary: "#475569",
      muted: "#7D8FA6",
    },
    textDark: {
      primary: "#F1F5F9",
      secondary: "#94A3B8",
      muted: "#64748B",
    },
  },
  emerald: {
    id: "emerald",
    label: "Bosque Esmeralda",
    preview: "#059669",
    lightSurfacePreview: "#F3F8F6",
    darkSurfacePreview: "#0F1D17",
    light: {
      50: "#ECFDF5",
      100: "#D1FAE5",
      200: "#A7F3D0",
      300: "#6EE7B7",
      400: "#34D399",
      500: "#10B981",
      600: "#059669",
      700: "#047857",
      800: "#065F46",
      900: "#064E3B",
    },
    dark: {
      50: "#0A231B",
      100: "#0F3327",
      200: "#144736",
      300: "#1B614A",
      400: "#34D399",
      500: "#10B981",
      600: "#10B981",
      700: "#6EE7B7",
      800: "#A7F3D0",
      900: "#D1FAE5",
    },
    surfaceLight: {
      900: "#F3F8F6",
      800: "#FFFFFF",
      700: "#E6F1EC",
      600: "#D3E5DD",
      500: "#B8D3C7",
    },
    surfaceDark: {
      900: "#08120E",
      800: "#0F1D17",
      700: "#172B22",
      600: "#223F33",
      500: "#315848",
    },
    textLight: {
      primary: "#0C1C15",
      secondary: "#425E52",
      muted: "#769487",
    },
    textDark: {
      primary: "#ECFDF5",
      secondary: "#9BC0B1",
      muted: "#688D7E",
    },
  },
  violet: {
    id: "violet",
    label: "Violeta Imperial",
    preview: "#7C3AED",
    lightSurfacePreview: "#F6F4FB",
    darkSurfacePreview: "#151126",
    light: {
      50: "#F5F3FF",
      100: "#EDE9FE",
      200: "#DDD6FE",
      300: "#C4B5FD",
      400: "#A78BFA",
      500: "#8B5CF6",
      600: "#7C3AED",
      700: "#6D28D9",
      800: "#5B21B6",
      900: "#4C1D95",
    },
    dark: {
      50: "#1D1333",
      100: "#291A47",
      200: "#392464",
      300: "#4F338A",
      400: "#A78BFA",
      500: "#8B5CF6",
      600: "#8B5CF6",
      700: "#C4B5FD",
      800: "#DDD6FE",
      900: "#EDE9FE",
    },
    surfaceLight: {
      900: "#F6F4FB",
      800: "#FFFFFF",
      700: "#ECE8F7",
      600: "#DDD6EE",
      500: "#C5B9E3",
    },
    surfaceDark: {
      900: "#0D0A17",
      800: "#151126",
      700: "#1F1938",
      600: "#2E2552",
      500: "#423670",
    },
    textLight: {
      primary: "#151026",
      secondary: "#544A73",
      muted: "#877DA6",
    },
    textDark: {
      primary: "#F4F0FF",
      secondary: "#ADA1CC",
      muted: "#7B6E9C",
    },
  },
  amber: {
    id: "amber",
    label: "Ámbar Dorado",
    preview: "#D97706",
    lightSurfacePreview: "#FAF7F2",
    darkSurfacePreview: "#1C160E",
    light: {
      50: "#FFFBEB",
      100: "#FEF3C7",
      200: "#FDE68A",
      300: "#FCD34D",
      400: "#FBBF24",
      500: "#F59E0B",
      600: "#D97706",
      700: "#B45309",
      800: "#92400E",
      900: "#78350F",
    },
    dark: {
      50: "#291C09",
      100: "#38260C",
      200: "#523611",
      300: "#734C17",
      400: "#FBBF24",
      500: "#F59E0B",
      600: "#E58E09",
      700: "#FCD34D",
      800: "#FDE68A",
      900: "#FEF3C7",
    },
    surfaceLight: {
      900: "#FAF7F2",
      800: "#FFFFFF",
      700: "#F2ECE1",
      600: "#E5DAC8",
      500: "#D1C1A7",
    },
    surfaceDark: {
      900: "#110D08",
      800: "#1C160E",
      700: "#282015",
      600: "#3B2F1F",
      500: "#52412B",
    },
    textLight: {
      primary: "#1F1609",
      secondary: "#66543C",
      muted: "#99856B",
    },
    textDark: {
      primary: "#FDF7ED",
      secondary: "#C2B197",
      muted: "#8F7E64",
    },
  },
  rose: {
    id: "rose",
    label: "Rosa Coral",
    preview: "#E11D48",
    lightSurfacePreview: "#FAF4F6",
    darkSurfacePreview: "#1D1116",
    light: {
      50: "#FFF1F2",
      100: "#FFE4E6",
      200: "#FECDD3",
      300: "#FDA4AF",
      400: "#FB7185",
      500: "#F43F5E",
      600: "#E11D48",
      700: "#BE123C",
      800: "#9F1239",
      900: "#881337",
    },
    dark: {
      50: "#2A1018",
      100: "#3B1622",
      200: "#541F30",
      300: "#782B43",
      400: "#FB7185",
      500: "#F43F5E",
      600: "#E11D48",
      700: "#FDA4AF",
      800: "#FECDD3",
      900: "#FFE4E6",
    },
    surfaceLight: {
      900: "#FAF4F6",
      800: "#FFFFFF",
      700: "#F3E6EA",
      600: "#E5D1D8",
      500: "#D1B5BF",
    },
    surfaceDark: {
      900: "#12090D",
      800: "#1D1116",
      700: "#291820",
      600: "#3D2430",
      500: "#543242",
    },
    textLight: {
      primary: "#211016",
      secondary: "#694A55",
      muted: "#9C7B87",
    },
    textDark: {
      primary: "#FFF0F4",
      secondary: "#C4A1AD",
      muted: "#916E7A",
    },
  },
};

/** Paleta modo CLARO (por defecto: crimson). */
const lightColors = {
  primary: accentPalettes.crimson.light,
  success: {
    50: "#ECFDF3",
    400: "#34D399",
    500: "#12B76A",
    600: "#059652",
  },
  danger: {
    50: "#FEF3F2",
    400: "#F97066",
    500: "#F04438",
    600: "#D92D20",
  },
  warning: {
    50: "#FFFAEB",
    400: "#FDB022",
    500: "#F79009",
    600: "#DC6803",
  },
  info: {
    50: "#EFF6FF",
    400: "#60A5FA",
    500: "#3B82F6",
    600: "#2563EB",
  },
  surface: accentPalettes.crimson.surfaceLight,
  text: accentPalettes.crimson.textLight,
  accent: {
    cyan: "#06AED4",
    purple: "#8B5CF6",
    pink: "#EC4899",
    indigo: "#6366F1",
    violet: "#A855F7",
    slate: "#64748B",
  },
  white: "#FFFFFF",
  black: "#000000",
};

/** Paleta modo OSCURO (por defecto: crimson). */
const darkColors = {
  ...lightColors,
  primary: accentPalettes.crimson.dark,
  success: {
    50: "#0B261A",
    400: "#4ADE80",
    500: "#22C55E",
    600: "#3FCF8E",
  },
  danger: {
    50: "#2B1211",
    400: "#F97066",
    500: "#F04438",
    600: "#F87171",
  },
  warning: {
    50: "#2B1E08",
    400: "#FDB022",
    500: "#F59E0B",
    600: "#FBBF24",
  },
  info: {
    50: "#0F1D36",
    400: "#60A5FA",
    500: "#3B82F6",
    600: "#93C5FD",
  },
  surface: accentPalettes.crimson.surfaceDark,
  text: accentPalettes.crimson.textDark,
};

const palettes = { light: lightColors, dark: darkColors };

/** Grupos de color que cambian con el tema (los que se resuelven por variable CSS). */
const THEMED_GROUPS = ["primary", "success", "danger", "warning", "info", "surface"];

/** "#faf7f5" → "250 247 245" (formato requerido por `rgb(var(--x) / <alpha-value>)`). */
function hexToTriplet(hex) {
  const h = hex.replace("#", "");
  const n = parseInt(h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

function buildThemeVars(palette) {
  const out = {};
  for (const group of THEMED_GROUPS) {
    for (const [shade, hex] of Object.entries(palette[group])) {
      out[`--color-${group}-${shade}`] = hexToTriplet(hex);
    }
  }
  for (const [name, hex] of Object.entries(palette.text)) {
    out[`--color-text-${name}`] = hexToTriplet(hex);
  }
  return out;
}

/** Devuelve la paleta completa (primarios + fondos + cards + textos) para una combinación de modo y tema */
function getThemePalette(mode = "light", accent = "crimson") {
  const isDark = mode === "dark";
  const base = isDark ? darkColors : lightColors;
  const accentDef = accentPalettes[accent] || accentPalettes.crimson;
  return {
    ...base,
    primary: isDark ? accentDef.dark : accentDef.light,
    surface: isDark ? accentDef.surfaceDark : accentDef.surfaceLight,
    text: isDark ? accentDef.textDark : accentDef.textLight,
  };
}

/** Devuelve el mapa de variables CSS para una combinación de modo y acento */
function getThemeVars(mode = "light", accent = "crimson") {
  return buildThemeVars(getThemePalette(mode, accent));
}

const themeVars = {
  light: buildThemeVars(lightColors),
  dark: buildThemeVars(darkColors),
};

/** Colores de Tailwind: cada token apunta a su variable CSS (cambia al alternar el tema). */
function buildTailwindColors() {
  const ref = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;
  const result = {};
  for (const group of THEMED_GROUPS) {
    result[group] = {};
    for (const shade of Object.keys(lightColors[group])) {
      result[group][shade] = ref(`${group}-${shade}`);
    }
  }
  for (const name of Object.keys(lightColors.text)) {
    result[`text-${name}`] = ref(`text-${name}`);
  }
  result.accent = lightColors.accent;
  return result;
}

const accountColors = [
  lightColors.primary[600],
  lightColors.success[500],
  lightColors.accent.cyan,
  lightColors.warning[500],
  lightColors.accent.purple,
  lightColors.accent.pink,
  lightColors.accent.indigo,
  lightColors.accent.slate,
];

module.exports = {
  lightColors,
  darkColors,
  palettes,
  accentPalettes,
  getThemePalette,
  getThemeVars,
  themeVars,
  buildTailwindColors,
  accountColors,
};
