/**
 * Fuente única de verdad de los colores de la app (modo claro, oscuro y paletas completas por tema).
 *
 * - Lo consume `tailwind.config.js` (Node/CJS) para generar las clases `bg-surface-900`, `text-text-primary`, etc.
 *   Cada color de tema se resuelve en runtime vía variable CSS: `rgb(var(--color-surface-900) / <alpha-value>)`.
 * - Lo consume `src/theme/useAppTheme.ts` para exponer `colors` (hex) a iconos, headers, gráficos, etc.
 *
 * ⚠️ Es JS (CommonJS) a propósito: Tailwind lo carga desde Node.
 */

/**
 * Paletas completas por tema de color (Acento + Fondos + Cards + Bordes + Textos en Claro y Oscuro)
 */
const accentPalettes = {
  crimson: {
    id: "crimson",
    label: "Bermellón UNPO",
    preview: "#c8102e",
    lightSurfacePreview: "#faf6f5",
    darkSurfacePreview: "#201819",
    light: {
      50: "#fff2f0",
      100: "#ffe3df",
      200: "#ffcac2",
      300: "#ffa597",
      400: "#f86a58",
      500: "#e23d28",
      600: "#c8102e",
      700: "#a6192e",
      800: "#7d1525",
      900: "#580f1a",
    },
    dark: {
      50: "#2a1411",
      100: "#3a1915",
      200: "#52211b",
      300: "#7a2f26",
      400: "#f86a58",
      500: "#ec4a35",
      600: "#dc2f3f",
      700: "#ff8d80",
      800: "#ffb0a6",
      900: "#ffd0ca",
    },
    surfaceLight: {
      900: "#faf6f5", // Fondo principal: marfil cálido
      800: "#ffffff", // Cards: blanco puro
      700: "#f3eae7", // Inputs y chips: arena rosada suave
      600: "#e5d8d4", // Divisores y bordes
      500: "#d2c1bc", // Bordes destacados
    },
    surfaceDark: {
      900: "#140f10", // Fondo principal: carbón granate
      800: "#201819", // Cards: obsidiana cálida
      700: "#2d2224", // Inputs y chips
      600: "#3e2f32", // Divisores y bordes
      500: "#544044", // Bordes destacados
    },
    textLight: {
      primary: "#1c1716",
      secondary: "#695d5a",
      muted: "#9c8e8a",
    },
    textDark: {
      primary: "#f7f0ef",
      secondary: "#bdaea9",
      muted: "#8c7d79",
    },
  },
  ocean: {
    id: "ocean",
    label: "Océano Azul",
    preview: "#2563eb",
    lightSurfacePreview: "#f0f5fc",
    darkSurfacePreview: "#131c31",
    light: {
      50: "#eff6ff",
      100: "#dbeafe",
      200: "#bfdbfe",
      300: "#93c5fd",
      400: "#60a5fa",
      500: "#3b82f6",
      600: "#2563eb",
      700: "#1d4ed8",
      800: "#1e40af",
      900: "#1e3a8a",
    },
    dark: {
      50: "#111c35",
      100: "#172548",
      200: "#1e3366",
      300: "#25468f",
      400: "#60a5fa",
      500: "#3b82f6",
      600: "#3b82f6",
      700: "#93c5fd",
      800: "#bfdbfe",
      900: "#dbeafe",
    },
    surfaceLight: {
      900: "#eef4fb", // Fondo principal: hielo ártico azulado
      800: "#f9fbff", // Cards: blanco glaciar con tinte cielo
      700: "#e0ebf8", // Inputs y chips: bruma marina
      600: "#c8daf0", // Divisores y bordes
      500: "#acc4e3", // Bordes destacados
    },
    surfaceDark: {
      900: "#0a101d", // Fondo principal: azul medianoche abisal
      800: "#131c31", // Cards: azul marino profundo
      700: "#1c2946", // Inputs y chips
      600: "#293b61", // Divisores y bordes
      500: "#395080", // Bordes destacados
    },
    textLight: {
      primary: "#0f172a",
      secondary: "#475569",
      muted: "#7c8ea6",
    },
    textDark: {
      primary: "#eef4ff",
      secondary: "#9fb0cc",
      muted: "#6e82a3",
    },
  },
  emerald: {
    id: "emerald",
    label: "Bosque Esmeralda",
    preview: "#059669",
    lightSurfacePreview: "#eff8f4",
    darkSurfacePreview: "#11221b",
    light: {
      50: "#ecfdf5",
      100: "#d1fae5",
      200: "#a7f3d0",
      300: "#6ee7b7",
      400: "#34d399",
      500: "#10b981",
      600: "#059669",
      700: "#047857",
      800: "#065f46",
      900: "#064e3b",
    },
    dark: {
      50: "#0b261e",
      100: "#0f3529",
      200: "#144938",
      300: "#1b634c",
      400: "#34d399",
      500: "#10b981",
      600: "#10b981",
      700: "#6ee7b7",
      800: "#a7f3d0",
      900: "#d1fae5",
    },
    surfaceLight: {
      900: "#edf7f2", // Fondo principal: salvia y menta suave
      800: "#f8fdfa", // Cards: blanco eucalipto
      700: "#dcf0e6", // Inputs y chips: verde salvia claro
      600: "#c4e2d4", // Divisores y bordes
      500: "#a8cfbd", // Bordes destacados
    },
    surfaceDark: {
      900: "#091510", // Fondo principal: bosque abisal
      800: "#11221b", // Cards: pino nocturno
      700: "#193228", // Inputs y chips
      600: "#254739", // Divisores y bordes
      500: "#34614f", // Bordes destacados
    },
    textLight: {
      primary: "#0c1f17",
      secondary: "#3f5e50",
      muted: "#759687",
    },
    textDark: {
      primary: "#ecfdf5",
      secondary: "#9ec2b3",
      muted: "#6c9182",
    },
  },
  violet: {
    id: "violet",
    label: "Violeta Imperial",
    preview: "#7c3aed",
    lightSurfacePreview: "#f4f1fc",
    darkSurfacePreview: "#1a142d",
    light: {
      50: "#f5f3ff",
      100: "#ede9fe",
      200: "#ddd6fe",
      300: "#c4b5fd",
      400: "#a78bfa",
      500: "#8b5cf6",
      600: "#7c3aed",
      700: "#6d28d9",
      800: "#5b21b6",
      900: "#4c1d95",
    },
    dark: {
      50: "#1f1435",
      100: "#2b1c4a",
      200: "#3b2667",
      300: "#51358c",
      400: "#a78bfa",
      500: "#8b5cf6",
      600: "#8b5cf6",
      700: "#c4b5fd",
      800: "#ddd6fe",
      900: "#ede9fe",
    },
    surfaceLight: {
      900: "#f3effc", // Fondo principal: bruma lavanda
      800: "#fbf9ff", // Cards: blanco amatista
      700: "#e7e0f8", // Inputs y chips: lavanda suave
      600: "#d4c8ef", // Divisores y bordes
      500: "#bcaeeb", // Bordes destacados
    },
    surfaceDark: {
      900: "#100c1c", // Fondo principal: cosmos nocturno
      800: "#1a142d", // Cards: violeta imperial oscuro
      700: "#261d40", // Inputs y chips
      600: "#372b59", // Divisores y bordes
      500: "#4c3c78", // Bordes destacados
    },
    textLight: {
      primary: "#17112b",
      secondary: "#554975",
      muted: "#887ca8",
    },
    textDark: {
      primary: "#f4f0ff",
      secondary: "#b1a5d1",
      muted: "#7e72a1",
    },
  },
  amber: {
    id: "amber",
    label: "Ámbar Dorado",
    preview: "#d97706",
    lightSurfacePreview: "#fbf5ea",
    darkSurfacePreview: "#221a0f",
    light: {
      50: "#fffbeb",
      100: "#fef3c7",
      200: "#fde68a",
      300: "#fcd34d",
      400: "#fbbf24",
      500: "#f59e0b",
      600: "#d97706",
      700: "#b45309",
      800: "#92400e",
      900: "#78350f",
    },
    dark: {
      50: "#2b1d09",
      100: "#3b280c",
      200: "#543811",
      300: "#754e17",
      400: "#fbbf24",
      500: "#f59e0b",
      600: "#e58e09",
      700: "#fcd34d",
      800: "#fde68a",
      900: "#fef3c7",
    },
    surfaceLight: {
      900: "#fbf5ea", // Fondo principal: arena dorada / pergamino solar
      800: "#fffcf5", // Cards: crema solar
      700: "#f2e6cf", // Inputs y chips: trigo cálido
      600: "#e2d0b0", // Divisores y bordes
      500: "#ceb790", // Bordes destacados
    },
    surfaceDark: {
      900: "#151009", // Fondo principal: espresso obsidiana
      800: "#221a0f", // Cards: bronce nocturno
      700: "#312617", // Inputs y chips
      600: "#463621", // Divisores y bordes
      500: "#5e492d", // Bordes destacados
    },
    textLight: {
      primary: "#211608",
      secondary: "#6b563b",
      muted: "#9e8769",
    },
    textDark: {
      primary: "#fdf7ed",
      secondary: "#c7b69b",
      muted: "#948266",
    },
  },
  rose: {
    id: "rose",
    label: "Rosa Coral",
    preview: "#e11d48",
    lightSurfacePreview: "#fcf1f4",
    darkSurfacePreview: "#24131a",
    light: {
      50: "#fff1f2",
      100: "#ffe4e6",
      200: "#fecdd3",
      300: "#fda4af",
      400: "#fb7185",
      500: "#f43f5e",
      600: "#e11d48",
      700: "#be123c",
      800: "#9f1239",
      900: "#881337",
    },
    dark: {
      50: "#2c1119",
      100: "#3d1723",
      200: "#572031",
      300: "#7a2c44",
      400: "#fb7185",
      500: "#f43f5e",
      600: "#e11d48",
      700: "#fda4af",
      800: "#fecdd3",
      900: "#ffe4e6",
    },
    surfaceLight: {
      900: "#fbf0f3", // Fondo principal: cuarzo rosa
      800: "#fff8fa", // Cards: blanco pétalo
      700: "#f4dee5", // Inputs y chips: rosa empolvado
      600: "#e6c6d1", // Divisores y bordes
      500: "#d4abb9", // Bordes destacados
    },
    surfaceDark: {
      900: "#160b10", // Fondo principal: terciopelo burdeos
      800: "#24131a", // Cards: ciruela nocturna
      700: "#331c26", // Inputs y chips
      600: "#482836", // Divisores y bordes
      500: "#613649", // Bordes destacados
    },
    textLight: {
      primary: "#241017",
      secondary: "#6e4855",
      muted: "#a17a87",
    },
    textDark: {
      primary: "#fff0f4",
      secondary: "#c9a5b1",
      muted: "#96727e",
    },
  },
};

/** Paleta modo CLARO (por defecto: crimson). */
const lightColors = {
  primary: accentPalettes.crimson.light,
  success: {
    50: "#ecfdf3",
    400: "#47cd89",
    500: "#17b26a",
    600: "#079455",
  },
  danger: {
    50: "#fef3f2",
    400: "#f97066",
    500: "#f04438",
    600: "#d92d20",
  },
  warning: {
    50: "#fffaeb",
    400: "#fdb022",
    500: "#f79009",
    600: "#dc6803",
  },
  surface: accentPalettes.crimson.surfaceLight,
  text: accentPalettes.crimson.textLight,
  accent: {
    cyan: "#06aed4",
    purple: "#9e77ed",
    pink: "#ec4899",
    indigo: "#8098f9",
    violet: "#c084fc",
    slate: "#9ea4c1",
  },
  white: "#ffffff",
  black: "#000000",
};

/** Paleta modo OSCURO (por defecto: crimson). */
const darkColors = {
  ...lightColors,
  primary: accentPalettes.crimson.dark,
  success: {
    50: "#0f2a1d",
    400: "#47cd89",
    500: "#17b26a",
    600: "#3fcf8e",
  },
  danger: {
    50: "#2d1412",
    400: "#f97066",
    500: "#f04438",
    600: "#e5483c",
  },
  warning: {
    50: "#2e2008",
    400: "#fdb022",
    500: "#f79009",
    600: "#fdb022",
  },
  surface: accentPalettes.crimson.surfaceDark,
  text: accentPalettes.crimson.textDark,
};

const palettes = { light: lightColors, dark: darkColors };

/** Grupos de color que cambian con el tema (los que se resuelven por variable CSS). */
const THEMED_GROUPS = ["primary", "success", "danger", "warning", "surface"];

/** "#faf7f5" → "250 247 245" (formato requerido por `rgb(var(--x) / <alpha-value>)`). */
function hexToTriplet(hex) {
  const h = hex.replace("#", "");
  const n = parseInt(h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/**
 * Nombre de la variable CSS de cada color de tema.
 *  - primary/success/danger/warning/surface → `--color-<grupo>-<tono>`  (ej: --color-surface-900)
 *  - text                                   → `--color-text-<nombre>`   (ej: --color-text-primary)
 */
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
  lightColors.primary[500],
  lightColors.success[500],
  lightColors.accent.cyan,
  lightColors.warning[500],
  lightColors.accent.purple,
  lightColors.accent.pink,
  lightColors.primary[600],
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
