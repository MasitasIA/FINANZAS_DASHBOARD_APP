import type { Currency } from "@/types";
import { toCents } from "@/utils/money";

export interface ExtractedAmount {
  amount: number;
  amountCents: number;
  currency: Currency;
  rawMatch: string;
}

/**
 * Patrones de privacidad estrictos: códigos OTP, 2FA, login, seguridad y marketing
 * que NUNCA deben interpretarse ni guardarse como movimientos financieros.
 */
const SENSITIVE_OR_NON_FINANCIAL_PATTERNS: RegExp[] = [
  /\b(c[oó]digo\s+de\s+(verificaci[oó]n|seguridad|acceso|confirmaci[oó]n)|otp|token\s+de\s+seguridad|clave\s+din[aá]mica|no\s+compartas\s+este\s+c[oó]digo|pin\s+de\s+seguridad|2fa|c[oó]digo\s+temporal)\b/i,
  /\b(inici[oó]\s+sesi[oó]n|nuevo\s+dispositivo|verific[aá]\s+tu\s+identidad|recuperar\s+contrase[nñ]a|cambio\s+de\s+clave|biometr[ií]a)\b/i,
  /\b(aprovech[aá]|descuento\s+exclusivo|cuotas\s+sin\s+inter[eé]s|te\s+invitamos|gan[aá]\s+hasta|ped[ií]\s+tu\s+pr[eé]stamo|l[ií]mite\s+disponible\s+para\s+vos|actualiz[aá]\s+la\s+app|conoc[eé]\s+las\s+novedades|promo(ci[oó]n)?\s+imperdible|beneficio\s+exclusivo)\b/i,
];

export function isSensitiveOrNonFinancialNotification(
  title: string,
  text: string,
): boolean {
  const combined = `${title} ${text}`.trim();
  if (!combined) return true;
  return SENSITIVE_OR_NON_FINANCIAL_PATTERNS.some((re) => re.test(combined));
}

/**
 * Parsea un string numérico manejando formatos argentinos (12.500,50 / 12.500 / 1.250.000,75)
 * e internacionales (49.99 / 1,250.50).
 */
export function parseFlexibleNumericString(rawNum: string): number | null {
  const cleaned = rawNum.trim().replace(/\s+/g, "");
  if (!cleaned) return null;

  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  let normalized = cleaned;

  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      // Formato argentino/europeo: 12.500,50
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      // Formato US: 12,500.50
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = cleaned.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      // Decimal argentino: 12500,50
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      // Separador de miles US: 12,500
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasDot) {
    const parts = cleaned.split(".");
    if (parts.length > 2) {
      // Múltiples puntos de miles: 1.250.000
      normalized = cleaned.replace(/\./g, "");
    } else if (parts.length === 2 && parts[1].length === 3) {
      // Punto de miles argentino típico: $12.500 o $1.000
      normalized = cleaned.replace(/\./g, "");
    } else {
      // Punto decimal: 49.99 o 12.5
      normalized = cleaned;
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

const CURRENCY_AMOUNT_REGEX =
  /(?:(U\$S|US\$|USD|EUR|ARS|€|\$)\s*(-?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d{1,2})?))|(?:(-?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d{1,2})?)\s*(USD|EUR|ARS|U\$S|US\$|€))/gi;

function mapSymbolToCurrency(
  symbol: string,
  defaultCurrency: Currency,
): Currency {
  const s = symbol.trim().toUpperCase();
  if (s === "USD" || s === "U$S" || s === "US$") return "USD";
  if (s === "EUR" || s === "€") return "EUR";
  if (s === "ARS") return "ARS";
  return defaultCurrency;
}

/**
 * Extrae el importe y moneda principal de una notificación financiera.
 * Nunca inventa un importe si no hay una cifra monetaria explícita.
 */
export function extractMonetaryAmount(
  text: string,
  defaultCurrency: Currency = "ARS",
): ExtractedAmount | null {
  if (!text) return null;
  CURRENCY_AMOUNT_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = CURRENCY_AMOUNT_REGEX.exec(text)) !== null) {
    const symbol = match[1] || match[4] || "$";
    const numStr = (match[2] || match[3] || "").replace(/^-/, "");
    const parsed = parseFlexibleNumericString(numStr);
    if (parsed !== null && parsed > 0 && parsed < 1_000_000_000) {
      const amountCents = toCents(parsed);
      return {
        amount: amountCents / 100,
        amountCents,
        currency: mapSymbolToCurrency(symbol, defaultCurrency),
        rawMatch: match[0],
      };
    }
  }
  return null;
}

/**
 * Convierte un timestamp (ms) a fecha YYYY-MM-DD en horario Argentina (GMT-3)
 * o extrae una fecha explícita válida (DD/MM/YYYY o YYYY-MM-DD) del texto si existe.
 */
export function extractNotificationDate(
  text: string,
  postTime: number,
): string {
  // 1. Buscar fecha explícita YYYY-MM-DD
  const isoMatch = /\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/.exec(
    text,
  );
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // 2. Buscar fecha explícita DD/MM/YYYY o DD-MM-YYYY
  const dmyFull = /\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])[/-](20\d{2})\b/.exec(
    text,
  );
  if (dmyFull) {
    const dd = dmyFull[1].padStart(2, "0");
    const mm = dmyFull[2].padStart(2, "0");
    return `${dmyFull[3]}-${mm}-${dd}`;
  }

  // 3. Fallback determinístico al postTime real de la notificación en GMT-3 (Buenos Aires)
  const safeMs =
    typeof postTime === "number" && Number.isFinite(postTime) && postTime > 0
      ? postTime
      : Date.now();
  const ba = new Date(safeMs - 3 * 60 * 60 * 1000);
  const y = ba.getUTCFullYear();
  const m = String(ba.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ba.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Normaliza texto eliminando tildes, signos extraños y espacios múltiples. */
export function normalizeText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Hash determinístico FNV-1a 64-bit hex (puro JS, sin dependencias de crypto web/node). */
export function deterministicHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, "0") +
    (h1 >>> 0).toString(16).padStart(8, "0")
  );
}
