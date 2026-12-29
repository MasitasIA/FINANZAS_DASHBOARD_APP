import type {
  FinancialAppDefinition,
  FinancialAppId,
  ParsedFinancialEvent,
  RawFinancialNotification,
} from "../types";
import { findFinancialAppByPackage } from "../registry";
import { parseWithBaseAdapter, type AdapterHints } from "./base";

/**
 * Adaptadores independientes por aplicación financiera argentina.
 * Cada adaptador declara patrones específicos del lenguaje real de sus notificaciones
 * para maximizar precisión sin asumir un único formato universal.
 */
const APP_ADAPTER_HINTS: Partial<Record<FinancialAppId, AdapterHints>> = {
  mercadopago: {
    extraMerchantPatterns: [
      /realizaste\s+un\s+pago\s+de\s+[^a-zA-Z]*[\d.,]+\s+a\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|con\b|$))/i,
      /pagaste\s+[^a-zA-Z]*[\d.,]+\s+(?:a|en)\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|con\b|$))/i,
      /recibiste\s+(?:una\s+transferencia\s+de|dinero\s+de)\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|$))/i,
      /transferiste\s+[^a-zA-Z]*[\d.,]+\s+a\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|$))/i,
    ],
    extraIncomePatterns: [/\b(te\s+transfirieron|rendimientos\s+de\s+mercado\s+pago|dinero\s+disponible\s+acreditado)\b/i],
    extraExpensePatterns: [/\b(pago\s+con\s+qr|pagaste\s+en\s+mercado\s+libre)\b/i],
  },
  uala: {
    extraMerchantPatterns: [
      /consumo\s+en\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|$))/i,
      /compra\s+aprobada\s+en\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|$))/i,
    ],
    extraIncomePatterns: [/\b(te\s+cargaron|carga\s+acreditada|rendimiento\s+fci)\b/i],
  },
  naranjax: {
    extraMerchantPatterns: [
      /pagaste\s+en\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|$))/i,
    ],
    extraIncomePatterns: [/\b(frascos?\s+generaron|tu\s+cuenta\s+remunerada)\b/i],
  },
  cuentadni: {
    extraMerchantPatterns: [
      /pagaste\s+con\s+qr\s+en\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|$))/i,
      /comercio\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|$))/i,
    ],
    extraExpensePatterns: [/\b(pago\s+en\s+comercio|compra\s+con\s+cuenta\s+dni)\b/i],
  },
  personalpay: {
    extraIncomePatterns: [/\b(reintegro\s+personal\s+pay|tu\s+dinero\s+creci[oó])\b/i],
  },
  brubank: {
    extraMerchantPatterns: [
      /compra\s+con\s+visa\s+en\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|$))/i,
      /gastaste\s+[^a-zA-Z]*[\d.,]+\s+en\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|$))/i,
    ],
  },
  bancoprovincia: {
    extraExpensePatterns: [/\b(compra\s+d[eé]bito|pago\s+bip)\b/i],
  },
  bna: {
    extraExpensePatterns: [/\b(modo\s+bna\+|pago\s+con\s+bna\+)\b/i],
  },
  bbva: {
    extraMerchantPatterns: [
      /consumo\s+(?:de\s+tarjeta\s+)?en\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|$))/i,
    ],
  },
  galicia: {
    extraMerchantPatterns: [
      /consumo\s+en\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|$))/i,
    ],
    extraIncomePatterns: [/\b(acreditaci[oó]n\s+de\s+haberes|fondo\s+fima)\b/i],
  },
  santander: {
    extraMerchantPatterns: [
      /consumo\s+aprobado\s+en\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|$))/i,
    ],
    extraIncomePatterns: [/\b(acreditaci[oó]n\s+en\s+tu\s+cuenta|superfondo)\b/i],
  },
};

/**
 * Interpreta una notificación financiera bruta despachando al adaptador específico
 * según el packageName oficial de la aplicación de origen.
 */
export function parseFinancialNotification(
  raw: RawFinancialNotification,
  customApps: FinancialAppDefinition[] = [],
): ParsedFinancialEvent | null {
  const app = findFinancialAppByPackage(raw.packageName, customApps);
  if (!app) {
    return null;
  }
  const hints = APP_ADAPTER_HINTS[app.id];
  return parseWithBaseAdapter(raw, app, hints);
}
