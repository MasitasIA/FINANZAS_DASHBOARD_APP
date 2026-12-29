import { transactionsService } from "@/services/transactions.service";
import type { Account, Category, Transaction } from "@/types";
import { parseFinancialNotification } from "./adapters";
import { classifyFinancialEvent } from "./classifier";
import {
  buildAutomationIdempotencyKey,
  checkForDuplicateNotification,
} from "./deduplicator";
import { normalizeText } from "./money-parser";
import type {
  AutomationAppConfig,
  DetectedNotificationRecord,
  FinancialAppDefinition,
  MerchantCategoryRule,
  RawFinancialNotification,
} from "./types";

export interface ProcessNotificationContext {
  userId: string;
  appConfigs: Record<string, AutomationAppConfig>;
  customApps: FinancialAppDefinition[];
  merchantRules: MerchantCategoryRule[];
  existingRecords: DetectedNotificationRecord[];
  existingTransactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  /** Inyección opcional para pruebas unitarias (por defecto usa transactionsService.create). */
  createTransaction?: typeof transactionsService.create;
}

export interface ProcessNotificationOutcome {
  record: DetectedNotificationRecord | null;
  didCreateTransaction: boolean;
}

function resolveDefaultAccount(
  appName: string,
  currency: string,
  configuredAccountId: string | null | undefined,
  accounts: Account[],
): Account | null {
  if (configuredAccountId) {
    const exact = accounts.find((a) => a.id === configuredAccountId);
    if (exact) return exact;
  }
  const normApp = normalizeText(appName);
  const byNameAndCurr = accounts.find(
    (a) =>
      (a.currency || "ARS") === currency &&
      normalizeText(a.name).includes(normApp),
  );
  if (byNameAndCurr) return byNameAndCurr;

  return null;
}

/**
 * Pipeline completo y determinístico de procesamiento de una notificación financiera:
 * 1. Verifica autorización por aplicación.
 * 2. Interpreta con adaptador específico.
 * 3. Detecta pagos rechazados (nunca genera gasto).
 * 4. Clasifica categoría (reglas del usuario > reglas integradas > revisión).
 * 5. Verifica duplicados contra historial y movimientos existentes.
 * 6. Registra automáticamente vía transactionsService.create (con idempotencyKey y soporte offline)
 *    o guarda como pendiente de confirmación / propuesta manual según modalidad de la app.
 */
export async function processRawNotification(
  raw: RawFinancialNotification,
  ctx: ProcessNotificationContext,
): Promise<ProcessNotificationOutcome> {
  const parsed = parseFinancialNotification(raw, ctx.customApps);
  if (!parsed) {
    return { record: null, didCreateTransaction: false };
  }

  const appConfig = ctx.appConfigs[parsed.appId];
  if (!appConfig || !appConfig.authorized) {
    return { record: null, didCreateTransaction: false };
  }

  const nowIso = new Date().toISOString();
  const resolvedAccount = resolveDefaultAccount(
    parsed.appName,
    parsed.currency,
    appConfig.defaultAccountId,
    ctx.accounts,
  );

  // Caso 1: Pago rechazado -> registrar solo en historial informativo, nunca crear gasto
  if (parsed.isRejected) {
    const record: DetectedNotificationRecord = {
      id: `rec_${raw.id}`,
      userId: ctx.userId,
      rawId: raw.id,
      notificationKey: parsed.notificationKey,
      contentHash: parsed.contentHash,
      appId: parsed.appId,
      appName: parsed.appName,
      operationType: parsed.operationType,
      transactionType: null,
      amount: parsed.amount,
      amountCents: parsed.amountCents,
      currency: parsed.currency,
      merchant: parsed.merchant,
      date: parsed.date,
      timestamp: parsed.timestamp,
      accountId: resolvedAccount?.id ?? null,
      categoryId: null,
      categoryLabel: null,
      confidence: parsed.confidence,
      needsReview: false,
      status: "rejected_payment",
      reason: "Pago rechazado: no se descontó del saldo",
      sanitizedSummary: parsed.sanitizedSummary,
      createdAt: nowIso,
      processedAt: nowIso,
    };
    return { record, didCreateTransaction: false };
  }

  // Caso 2: Detección de duplicados multicapa
  const dupCheck = checkForDuplicateNotification(
    parsed,
    ctx.existingRecords,
    ctx.existingTransactions,
    resolvedAccount?.id ?? null,
  );

  if (dupCheck.isDuplicate) {
    const record: DetectedNotificationRecord = {
      id: `rec_${raw.id}`,
      userId: ctx.userId,
      rawId: raw.id,
      notificationKey: parsed.notificationKey,
      contentHash: parsed.contentHash,
      appId: parsed.appId,
      appName: parsed.appName,
      operationType: parsed.operationType,
      transactionType: parsed.transactionType,
      amount: parsed.amount,
      amountCents: parsed.amountCents,
      currency: parsed.currency,
      merchant: parsed.merchant,
      date: parsed.date,
      timestamp: parsed.timestamp,
      accountId: resolvedAccount?.id ?? null,
      categoryId: null,
      categoryLabel: null,
      confidence: parsed.confidence,
      needsReview: false,
      status: "duplicate_skipped",
      duplicateOfId:
        dupCheck.matchedTransactionId ?? dupCheck.matchedRecordId ?? null,
      reason: dupCheck.reason,
      sanitizedSummary: parsed.sanitizedSummary,
      createdAt: nowIso,
      processedAt: nowIso,
    };
    return { record, didCreateTransaction: false };
  }

  // Caso 3: Clasificación inteligente
  const classification = classifyFinancialEvent(
    parsed,
    ctx.categories,
    ctx.merchantRules,
  );

  const combinedConfidence = Number(
    ((parsed.confidence + classification.confidence) / 2).toFixed(2),
  );
  const minConfidence = appConfig.minConfidence ?? 0.78;
  const canAutoRegister =
    appConfig.mode === "auto" &&
    !classification.needsReview &&
    Boolean(classification.categoryId) &&
    Boolean(resolvedAccount) &&
    Boolean(parsed.transactionType) &&
    combinedConfidence >= minConfidence;

  // Caso 4: Registro automático directo usando el motor financiero existente
  if (
    canAutoRegister &&
    resolvedAccount &&
    classification.categoryId &&
    parsed.transactionType
  ) {
    const createFn = ctx.createTransaction ?? transactionsService.create;
    const idempotencyKey = buildAutomationIdempotencyKey(parsed);
    try {
      const response = await createFn({
        accountId: resolvedAccount.id,
        categoryId: classification.categoryId,
        type: parsed.transactionType,
        amount: parsed.amount,
        amountCents: parsed.amountCents,
        currency: parsed.currency,
        description: parsed.merchant,
        note: `Detectado automáticamente desde ${parsed.appName}`,
        date: parsed.date,
        idempotencyKey,
        tags: ["auto", parsed.appId.replace("custom:", "")],
      });

      const record: DetectedNotificationRecord = {
        id: `rec_${raw.id}`,
        userId: ctx.userId,
        rawId: raw.id,
        notificationKey: parsed.notificationKey,
        contentHash: parsed.contentHash,
        appId: parsed.appId,
        appName: parsed.appName,
        operationType: parsed.operationType,
        transactionType: parsed.transactionType,
        amount: parsed.amount,
        amountCents: parsed.amountCents,
        currency: parsed.currency,
        merchant: parsed.merchant,
        date: parsed.date,
        timestamp: parsed.timestamp,
        accountId: resolvedAccount.id,
        categoryId: classification.categoryId,
        categoryLabel: classification.categoryLabel,
        confidence: combinedConfidence,
        needsReview: false,
        status: "auto_registered",
        registeredTransactionId: response.data?.id ?? null,
        sanitizedSummary: parsed.sanitizedSummary,
        createdAt: nowIso,
        processedAt: nowIso,
      };
      return { record, didCreateTransaction: true };
    } catch (err: any) {
      const record: DetectedNotificationRecord = {
        id: `rec_${raw.id}`,
        userId: ctx.userId,
        rawId: raw.id,
        notificationKey: parsed.notificationKey,
        contentHash: parsed.contentHash,
        appId: parsed.appId,
        appName: parsed.appName,
        operationType: parsed.operationType,
        transactionType: parsed.transactionType,
        amount: parsed.amount,
        amountCents: parsed.amountCents,
        currency: parsed.currency,
        merchant: parsed.merchant,
        date: parsed.date,
        timestamp: parsed.timestamp,
        accountId: resolvedAccount.id,
        categoryId: classification.categoryId,
        categoryLabel: classification.categoryLabel,
        confidence: combinedConfidence,
        needsReview: true,
        status: "pending_confirmation",
        reason: err?.message || "Enviado a confirmación por error al registrar",
        sanitizedSummary: parsed.sanitizedSummary,
        createdAt: nowIso,
      };
      return { record, didCreateTransaction: false };
    }
  }

  // Caso 5: Modo confirmación, modo manual, o confianza insuficiente -> revisión
  const nextStatus =
    appConfig.mode === "manual" ? "proposal" : "pending_confirmation";
  const reason =
    appConfig.mode === "auto"
      ? !resolvedAccount
        ? `Asocia una cuenta de UNPO a ${parsed.appName} para activar registro automático`
        : "Categoría con baja confianza: requiere confirmación"
      : undefined;

  const record: DetectedNotificationRecord = {
    id: `rec_${raw.id}`,
    userId: ctx.userId,
    rawId: raw.id,
    notificationKey: parsed.notificationKey,
    contentHash: parsed.contentHash,
    appId: parsed.appId,
    appName: parsed.appName,
    operationType: parsed.operationType,
    transactionType: parsed.transactionType,
    amount: parsed.amount,
    amountCents: parsed.amountCents,
    currency: parsed.currency,
    merchant: parsed.merchant,
    date: parsed.date,
    timestamp: parsed.timestamp,
    accountId: resolvedAccount?.id ?? null,
    categoryId: classification.categoryId,
    categoryLabel: classification.categoryLabel,
    confidence: combinedConfidence,
    needsReview: classification.needsReview || !resolvedAccount,
    status: nextStatus,
    reason,
    sanitizedSummary: parsed.sanitizedSummary,
    createdAt: nowIso,
  };

  return { record, didCreateTransaction: false };
}
