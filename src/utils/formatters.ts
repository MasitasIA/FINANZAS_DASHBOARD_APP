import type { Currency } from "@/types";

/**
 * Parsea una fecha ISO, SQLite ("YYYY-MM-DD HH:mm:ss") o cadena de fecha pura ("YYYY-MM-DD")
 * garantizando que no sufra desplazamientos de día por zonas horarias (ej. UTC-3 en Argentina).
 */
export function parseSafeDate(input: string | Date): Date {
  if (input instanceof Date) return input;
  if (!input || typeof input !== "string") return new Date();

  const trimmed = input.trim();

  // Caso 1: Cadena pura de fecha "YYYY-MM-DD"
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split("-").map((n) => parseInt(n, 10));
    // Construir al mediodía local (12:00) para evitar desbordes de día por DST o huso horario
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }

  // Caso 2: Formato SQLite "YYYY-MM-DD HH:mm:ss" (guardado en UTC)
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed.replace(" ", "T")}Z`);
  }

  // Caso 3: ISO estándar u otros formatos
  const parsed = new Date(trimmed);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
}

/**
 * Formatea un número como moneda según el código ISO.
 */
export function formatCurrency(
  amount: number,
  currency: Currency = "ARS"
): string {
  const hasDecimals = Math.abs(amount % 1) > 0.001;
  return new Intl.NumberFormat("es-AR", {
    style:                 "currency",
    currency,
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Formatea una fecha ISO o string a texto legible en español.
 */
export function formatDate(
  isoString: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }
): string {
  return parseSafeDate(isoString).toLocaleDateString("es-AR", options);
}

/**
 * Retorna "Hoy", "Ayer" o la fecha formateada.
 */
export function formatRelativeDate(isoString: string): string {
  const date = parseSafeDate(isoString);
  const now  = new Date();

  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) return "Hoy";

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) return "Ayer";

  return formatDate(isoString);
}

/**
 * Formatea en tiempo real un string numérico ingresado en un TextInput
 * agregando puntos separadores de miles (ej: "1000000" -> "1.000.000", "12500,5" -> "12.500,5").
 * Usa "." para miles y "," para decimales (hasta 2 dígitos decimales).
 */
export function formatMoneyInput(raw: string, allowNegative = false): string {
  if (!raw) return "";

  const isNegative = allowNegative && raw.trim().startsWith("-");
  // Quitar puntos de miles existentes y cualquier carácter no numérico excepto coma decimal
  const cleaned = raw.replace(/\./g, "").replace(/[^0-9,]/g, "");

  if (!cleaned) return isNegative ? "-" : "";

  const commaIdx = cleaned.indexOf(",");
  let intPart = commaIdx >= 0 ? cleaned.slice(0, commaIdx) : cleaned;
  const decPart =
    commaIdx >= 0 ? cleaned.slice(commaIdx + 1).replace(/,/g, "").slice(0, 2) : null;

  // Quitar ceros a la izquierda innecesarios (pero conservar un "0" si es todo ceros o empieza con coma)
  intPart = intPart.replace(/^0+(?=\d)/, "");
  if (intPart === "" && decPart !== null) {
    intPart = "0";
  }

  // Insertar puntos separadores de miles cada 3 dígitos desde la derecha
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const sign = isNegative ? "-" : "";

  if (decPart !== null) {
    return `${sign}${formattedInt},${decPart}`;
  }
  return `${sign}${formattedInt}`;
}

/**
 * Parsea un string formateado con puntos de miles y coma decimal a número JS.
 * Ej: "1.000.000,50" -> 1000000.5, "1.000.000" -> 1000000, "" -> NaN.
 */
export function parseMoneyInput(formatted: string): number {
  if (!formatted) return NaN;
  const cleaned = formatted.trim().replace(/\./g, "").replace(",", ".");
  if (!cleaned || cleaned === "-" || cleaned === ".") return NaN;
  return parseFloat(cleaned);
}

/**
 * Convierte un número JS (ej. 1000000 o 1250.5) al string formateado para inicializar un TextInput.
 * Ej: 1000000 -> "1.000.000", 1250.5 -> "1.250,5".
 */
export function numberToMoneyInput(value: number | null | undefined): string {
  if (value === null || value === undefined || isNaN(value)) return "";
  const isNeg = value < 0;
  const abs = Math.abs(value);
  const rounded = Math.round(abs * 100) / 100;
  const [intStr, decStr] = String(rounded).split(".");
  const formattedInt = intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const sign = isNeg ? "-" : "";
  return decStr ? `${sign}${formattedInt},${decStr}` : `${sign}${formattedInt}`;
}

/**
 * Devuelve la fecha local en formato "YYYY-MM-DD" sin desfases por huso horario UTC.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formatea un monto respetando el modo privacidad (oculta importes con ••••••).
 */
export function formatMoneyPrivacy(
  amount: number,
  currency: Currency = "ARS",
  privacyMode = false,
): string {
  if (privacyMode) return `${currency} ••••••`;
  return formatCurrency(amount, currency);
}

/**
 * Calcula el equivalente mensual unificado de un monto recurrente (mensual, anual o semanal).
 * Usa 52/12 (~4.3333) semanas por mes para consistencia entre reportes, simulador y automáticos.
 */
export function getMonthlyEquivalent(
  amount: number,
  frequency: "monthly" | "yearly" | "weekly" = "monthly",
): number {
  if (frequency === "weekly") return amount * (52 / 12);
  if (frequency === "yearly") return amount / 12;
  return amount;
}


