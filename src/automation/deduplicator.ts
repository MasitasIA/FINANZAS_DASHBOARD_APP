import type { Transaction } from "@/types";
import type {
  DetectedNotificationRecord,
  ParsedFinancialEvent,
} from "./types";
import { normalizeText } from "./money-parser";
import { toCents } from "@/utils/money";

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  reason?: string;
  matchedRecordId?: string;
  matchedTransactionId?: string;
}

const SAME_CONTENT_WINDOW_MS = 15 * 60 * 1000; // 15 min para reintentos / notificaciones agrupadas
const MANUAL_MATCH_WINDOW_MS = 10 * 60 * 1000; // 10 min para asociar con carga manual reciente

function merchantsAreSimilar(a: string, b: string): boolean {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 4 && nb.includes(na)) return true;
  if (nb.length >= 4 && na.includes(nb)) return true;
  return false;
}

/**
 * Motor multicapa de detección de duplicados:
 * 1. notificationKey exacto (re-entrega del sistema).
 * 2. externalId exacto (mismo número de comprobante/operación).
 * 3. contentHash normalizado dentro de ventana temporal (reintentos/agrupadas).
 * 4. Comparación semántica contra registros previos y transacciones ya existentes
 *    (permite dos compras reales iguales en horarios distintos o comercios distintos).
 */
export function checkForDuplicateNotification(
  event: ParsedFinancialEvent,
  existingRecords: DetectedNotificationRecord[],
  existingTransactions: Transaction[],
  targetAccountId?: string | null,
): DuplicateCheckResult {
  // 1. Coincidencia exacta por notificationKey o rawId
  for (const rec of existingRecords) {
    if (
      rec.notificationKey === event.notificationKey ||
      rec.rawId === event.rawId
    ) {
      return {
        isDuplicate: true,
        reason: "Notificación ya procesada anteriormente",
        matchedRecordId: rec.id,
      };
    }

    // 2. Mismo hash de contenido dentro de la ventana de 15 minutos
    if (
      rec.contentHash === event.contentHash &&
      Math.abs(event.timestamp - rec.timestamp) <= SAME_CONTENT_WINDOW_MS
    ) {
      return {
        isDuplicate: true,
        reason: "Notificación repetida o agrupada en ventana de 15 min",
        matchedRecordId: rec.id,
      };
    }

    // 3. Mismo importe, app, comercio y operación dentro de ventana de 5 minutos
    if (
      rec.appId === event.appId &&
      rec.amountCents === event.amountCents &&
      rec.currency === event.currency &&
      rec.operationType === event.operationType &&
      merchantsAreSimilar(rec.merchant, event.merchant) &&
      Math.abs(event.timestamp - rec.timestamp) <= 5 * 60 * 1000
    ) {
      return {
        isDuplicate: true,
        reason: "Movimiento idéntico detectado hace pocos minutos",
        matchedRecordId: rec.id,
      };
    }
  }

  // 4. Asociación contra movimientos ya registrados manualmente en UNPO
  if (event.transactionType) {
    for (const tx of existingTransactions) {
      const txCents =
        typeof tx.amountCents === "number"
          ? Math.round(tx.amountCents)
          : toCents(tx.amount);

      if (txCents !== event.amountCents) continue;
      if (tx.currency !== event.currency) continue;
      if (tx.type !== event.transactionType) continue;
      if (targetAccountId && tx.accountId !== targetAccountId) continue;

      const txDate = (tx.date || tx.createdAt || "").slice(0, 10);
      if (txDate !== event.date) continue;

      const sameMerchant = merchantsAreSimilar(tx.description || "", event.merchant);
      const txCreatedMs = Date.parse(tx.createdAt || tx.date || "");
      const withinTimeWindow =
        Number.isFinite(txCreatedMs) &&
        Math.abs(event.timestamp - txCreatedMs) <= MANUAL_MATCH_WINDOW_MS;

      if (sameMerchant && withinTimeWindow) {
        return {
          isDuplicate: true,
          reason: "Asociado a un movimiento existente con mismo importe, comercio y horario",
          matchedTransactionId: tx.id,
        };
      }
    }
  }

  return { isDuplicate: false };
}

/**
 * Clave de idempotencia determinística para enviar al endpoint seguro `/transactions`.
 * Incluye ventana de 5 minutos para permitir dos compras reales distintas el mismo día
 * mientras bloquea reintentos de red de la misma notificación.
 */
export function buildAutomationIdempotencyKey(
  event: ParsedFinancialEvent,
): string {
  const fiveMinBucket = Math.floor(event.timestamp / (5 * 60 * 1000));
  return `auto-${event.appId}-${event.contentHash.slice(0, 12)}-${fiveMinBucket}`;
}
