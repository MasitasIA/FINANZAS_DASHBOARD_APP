import type { TransactionType } from "@/types";
import type {
  FinancialAppDefinition,
  OperationType,
  ParsedFinancialEvent,
  RawFinancialNotification,
} from "../types";
import {
  deterministicHash,
  extractMonetaryAmount,
  extractNotificationDate,
  isSensitiveOrNonFinancialNotification,
  normalizeText,
} from "../money-parser";

export interface AdapterHints {
  extraRejectedPatterns?: RegExp[];
  extraIncomePatterns?: RegExp[];
  extraExpensePatterns?: RegExp[];
  extraMerchantPatterns?: RegExp[];
}

const REJECTED_PATTERNS = [
  /\b(rechazad[oa]|denegad[oa]|fall[oó]|no\s+pudo\s+procesarse|sin\s+fondos|saldo\s+insuficiente|no\s+se\s+pudo\s+realizar|pago\s+fallido|operaci[oó]n\s+rechazada|compra\s+rechazada)\b/i,
];

const YIELD_PATTERNS = [
  /\b(rendimiento(s)?|generaste|ganancias?\s+de\s+tu\s+cuenta|intereses?\s+ganados|fondo\s+com[uú]n|dinero\s+invertido\s+gener[oó])\b/i,
];

const REFUND_PATTERNS = [
  /\b(devoluci[oó]n|te\s+devolvimos|reembolso|anulaci[oó]n\s+de\s+compra|contracargo|reversi[oó]n)\b/i,
];

const CASHBACK_PATTERNS = [
  /\b(reintegro|cashback|te\s+reintegramos|ahorraste\s+con\s+reintegro)\b/i,
];

const TRANSFER_IN_PATTERNS = [
  /\b(recibiste\s+(una\s+)?transferencia|te\s+transfirieron|te\s+envi[oó]|te\s+pagaron|recibiste\s+dinero|acreditaci[oó]n\s+de\s+transferencia|acreditamos\s+tu\s+transferencia|ingresaste\s+dinero|te\s+ingresaron|recibiste\s+\$|recibiste\s+usd|recibiste\s+ars)\b/i,
];

const TRANSFER_OUT_PATTERNS = [
  /\b(transferiste|enviaste\s+(una\s+)?transferencia|enviaste\s+dinero|transferencia\s+enviada|transferencia\s+realizada|enviaste\s+\$|enviaste\s+usd|enviaste\s+ars)\b/i,
];

const AUTO_DEBIT_PATTERNS = [
  /\b(d[eé]bito\s+autom[aá]tico|se\s+debit[oó]\s+autom[aá]ticamente|pago\s+autom[aá]tico)\b/i,
];

const SUBSCRIPTION_PATTERNS = [
  /\b(suscripci[oó]n|membres[ií]a|renovaci[oó]n\s+mensual|netflix|spotify|disney\+?|youtube\s+premium|prime\s+video|hbo|max|apple\.com|icloud|google\s+one|chatgpt|openai|xbox|playstation)\b/i,
];

const SERVICE_PATTERNS = [
  /\b(pagaste\s+(tu\s+)?(servicio|factura|boleta)|pago\s+de\s+servicio|edesur|edenor|metrogas|aysa|personal\s+flow|fibertel|telecentro|movistar|claro|expensas|abl|arba|agip)\b/i,
];

const WITHDRAWAL_PATTERNS = [
  /\b(extracci[oó]n|retiraste\s+efectivo|retiro\s+de\s+efectivo|cajero\s+autom[aá]tico)\b/i,
];

const CARD_PAYMENT_PATTERNS = [
  /\b(pagaste\s+(tu\s+)?resumen|pago\s+de\s+tarjeta|pago\s+con\s+tarjeta|consumo\s+(con\s+)?tarjeta|compra\s+con\s+tarjeta|visa|mastercard|amex)\b/i,
];

const PURCHASE_PATTERNS = [
  /\b(pagaste|realizaste\s+un\s+pago|compra\s+(en|por|aprobada)|consumo\s+(aprobado|en|por)|pago\s+aprobado|pago\s+realizado|abonaste|gastaste|se\s+debit[oó]|pago\s+qr)\b/i,
];

const MERCHANT_EXTRACTORS: RegExp[] = [
  // "Realizaste un pago de $12.500 a Netflix" / "Pagaste $5.000 en Carrefour"
  /\b(?:a|en|de|para|comercio:?|establecimiento:?)\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|con\b|el\s+\d|usando\b|desde\b|tarjeta\b|cuenta\b|cvu\b|cbu\b|ref\b|id\b|\(|\$|USD|ARS|EUR|$))/i,
  // "Compra aprobada en YPF"
  /\b(?:compra|consumo|pago|suscripci[oó]n|d[eé]bito)\s+(?:aprobada?\s+)?(?:en|a|de)\s+([A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.*+\-/' ]{1,42}?)(?=\s*(?:\.|,|por\b|con\b|\$|USD|ARS|EUR|$))/i,
];

const CARD_LAST4_REGEX = /(?:terminada\s+en|finalizada\s+en|\*{2,4}|xxxx)\s*(\d{4})\b/i;
const EXTERNAL_ID_REGEX = /\b(?:operaci[oó]n|comprobante|ref(?:erencia)?|id|c[oó]digo)\s*(?:#|n[°º]?|:)?\s*([A-Z0-9-]{6,24})\b/i;

export function detectOperationType(
  combined: string,
  hints?: AdapterHints,
): { operationType: OperationType; transactionType: TransactionType | null; isRejected: boolean } {
  const rejectedList = [...REJECTED_PATTERNS, ...(hints?.extraRejectedPatterns ?? [])];
  if (rejectedList.some((re) => re.test(combined))) {
    return { operationType: "payment_rejected", transactionType: null, isRejected: true };
  }

  if (YIELD_PATTERNS.some((re) => re.test(combined))) {
    return { operationType: "yield", transactionType: "income", isRejected: false };
  }

  if (REFUND_PATTERNS.some((re) => re.test(combined))) {
    return { operationType: "refund", transactionType: "income", isRejected: false };
  }

  if (CASHBACK_PATTERNS.some((re) => re.test(combined))) {
    return { operationType: "cashback", transactionType: "income", isRejected: false };
  }

  if (
    TRANSFER_IN_PATTERNS.some((re) => re.test(combined)) ||
    (hints?.extraIncomePatterns ?? []).some((re) => re.test(combined))
  ) {
    return { operationType: "transfer_in", transactionType: "income", isRejected: false };
  }

  if (TRANSFER_OUT_PATTERNS.some((re) => re.test(combined))) {
    return { operationType: "transfer_out", transactionType: "expense", isRejected: false };
  }

  if (WITHDRAWAL_PATTERNS.some((re) => re.test(combined))) {
    return { operationType: "withdrawal", transactionType: "expense", isRejected: false };
  }

  if (AUTO_DEBIT_PATTERNS.some((re) => re.test(combined))) {
    return { operationType: "automatic_debit", transactionType: "expense", isRejected: false };
  }

  if (SUBSCRIPTION_PATTERNS.some((re) => re.test(combined))) {
    return { operationType: "subscription", transactionType: "expense", isRejected: false };
  }

  if (SERVICE_PATTERNS.some((re) => re.test(combined))) {
    return { operationType: "service_payment", transactionType: "expense", isRejected: false };
  }

  if (CARD_PAYMENT_PATTERNS.some((re) => re.test(combined))) {
    return { operationType: "card_payment", transactionType: "expense", isRejected: false };
  }

  if (
    PURCHASE_PATTERNS.some((re) => re.test(combined)) ||
    (hints?.extraExpensePatterns ?? []).some((re) => re.test(combined))
  ) {
    return { operationType: "purchase", transactionType: "expense", isRejected: false };
  }

  return { operationType: "unknown", transactionType: null, isRejected: false };
}

export function extractMerchant(
  title: string,
  text: string,
  appName: string,
  operationType: OperationType,
  hints?: AdapterHints,
): string {
  const candidates = [
    ...(hints?.extraMerchantPatterns ?? []),
    ...MERCHANT_EXTRACTORS,
  ];

  // Priorizar extracción sobre el cuerpo (text) para no mezclar el título de la app
  const sources = [text, title].filter((s) => s.trim().length > 0);
  for (const source of sources) {
    for (const re of candidates) {
      const m = re.exec(source);
      if (m && m[1]) {
        const cleaned = m[1]
          .trim()
          .replace(/^(tu\s+cuenta|tu\s+tarjeta|la\s+cuenta)\s+/i, "")
          .replace(/[\s.,;:-]+$/, "");
        if (
          cleaned.length >= 2 &&
          !/^(un|una|el|la|tu|su|pesos|dolares|ars|usd|eur)$/i.test(cleaned)
        ) {
          return cleaned;
        }
      }
    }
  }

  if (operationType === "yield") return `Rendimientos ${appName}`;
  if (operationType === "cashback") return `Reintegro ${appName}`;
  if (operationType === "refund") return `Devolución ${appName}`;
  if (operationType === "withdrawal") return `Extracción ${appName}`;
  if (operationType === "transfer_in") return `Transferencia recibida (${appName})`;
  if (operationType === "transfer_out") return `Transferencia enviada (${appName})`;
  return appName;
}

/**
 * Parser base determinístico compartido por todos los adaptadores bancarios y billeteras.
 */
export function parseWithBaseAdapter(
  raw: RawFinancialNotification,
  app: FinancialAppDefinition,
  hints?: AdapterHints,
): ParsedFinancialEvent | null {
  if (isSensitiveOrNonFinancialNotification(raw.title, raw.text)) {
    return null;
  }

  const combined = `${raw.title} ${raw.text} ${raw.subText ?? ""}`.trim();
  const extractedAmount = extractMonetaryAmount(combined, app.defaultCurrency);
  if (!extractedAmount) {
    // Regla estricta: nunca inventar importes cuando falta información
    return null;
  }

  const { operationType, transactionType, isRejected } = detectOperationType(
    combined,
    hints,
  );

  // Si no reconocimos operación y no es rechazo, no inventar tipo de movimiento
  if (operationType === "unknown") {
    return null;
  }

  const merchant = extractMerchant(
    raw.title,
    raw.text,
    app.name,
    operationType,
    hints,
  );
  const date = extractNotificationDate(combined, raw.postTime);
  const cardMatch = CARD_LAST4_REGEX.exec(combined);
  const extMatch = EXTERNAL_ID_REGEX.exec(combined);

  // Cálculo determinístico de confianza
  let confidence = 0.73;
  if (extractedAmount.amountCents > 0) confidence += 0.15;
  if (merchant && merchant !== app.name) confidence += 0.11;
  confidence = Math.min(0.99, Number(confidence.toFixed(2)));

  const normalizedFingerprint = [
    app.id,
    operationType,
    extractedAmount.amountCents,
    extractedAmount.currency,
    normalizeText(merchant),
    date,
  ].join("|");

  const contentHash =
    raw.contentHash || deterministicHash(normalizedFingerprint);

  // Resumen sanitizado (sin almacenar datos innecesarios ni texto crudo sensible)
  const sanitizedSummary = `${app.name} · ${merchant} · ${extractedAmount.currency} ${extractedAmount.amount.toFixed(2)}`;

  return {
    rawId: raw.id,
    notificationKey: raw.notificationKey,
    appId: app.id,
    appName: app.name,
    packageName: raw.packageName,
    operationType,
    transactionType,
    amount: extractedAmount.amount,
    amountCents: extractedAmount.amountCents,
    currency: extractedAmount.currency,
    merchant,
    date,
    timestamp: raw.postTime || Date.now(),
    externalId: extMatch?.[1],
    cardLast4: cardMatch?.[1],
    sourceAccountHint: cardMatch?.[1]
      ? `${app.name} •••• ${cardMatch[1]}`
      : app.name,
    isRejected,
    confidence,
    contentHash,
    sanitizedSummary,
  };
}
