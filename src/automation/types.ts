import type { Currency, IconName, TransactionType } from "@/types";

export type FinancialAppId =
  | "mercadopago"
  | "uala"
  | "naranjax"
  | "cuentadni"
  | "personalpay"
  | "brubank"
  | "bancoprovincia"
  | "bna"
  | "bbva"
  | "galicia"
  | "santander"
  | `custom:${string}`;

export type OperationType =
  | "purchase"
  | "automatic_debit"
  | "service_payment"
  | "subscription"
  | "transfer_in"
  | "transfer_out"
  | "card_payment"
  | "withdrawal"
  | "refund"
  | "cashback"
  | "yield"
  | "payment_rejected"
  | "unknown";

export type AutomationMode = "auto" | "confirm" | "manual";

export interface FinancialAppDefinition {
  id: FinancialAppId;
  name: string;
  shortName: string;
  packageNames: string[];
  color: string;
  icon: IconName;
  kind: "wallet" | "bank" | "custom";
  defaultCurrency: Currency;
}

export interface RawFinancialNotification {
  id: string;
  notificationKey: string;
  packageName: string;
  title: string;
  text: string;
  subText?: string;
  postTime: number;
  contentHash?: string;
  isGroup?: boolean;
}

export interface ParsedFinancialEvent {
  rawId: string;
  notificationKey: string;
  appId: FinancialAppId;
  appName: string;
  packageName: string;
  operationType: OperationType;
  transactionType: TransactionType | null;
  amount: number;
  amountCents: number;
  currency: Currency;
  merchant: string;
  date: string; // YYYY-MM-DD (hora local / Buenos Aires)
  timestamp: number;
  externalId?: string;
  cardLast4?: string;
  sourceAccountHint?: string;
  destinationAccountHint?: string;
  isRejected: boolean;
  confidence: number; // 0.0 - 1.0
  contentHash: string;
  sanitizedSummary: string;
}

export interface ClassificationResult {
  categoryId: string | null;
  categoryLabel: string | null;
  confidence: number; // 0.0 - 1.0
  matchedRuleId?: string;
  needsReview: boolean;
}

export interface MerchantCategoryRule {
  id: string;
  pattern: string; // texto normalizado (ej: "netflix", "carrefour")
  categoryId: string;
  categoryName?: string;
  operationType?: OperationType;
  isUserDefined: boolean;
  hitCount: number;
  updatedAt: string;
}

export interface AutomationAppConfig {
  appId: FinancialAppId;
  authorized: boolean;
  mode: AutomationMode;
  defaultAccountId?: string | null;
  minConfidence?: number; // por defecto 0.8
}

export type DetectedRecordStatus =
  | "auto_registered"
  | "pending_confirmation"
  | "proposal"
  | "confirmed"
  | "duplicate_skipped"
  | "rejected_payment"
  | "ignored"
  | "error";

export interface DetectedNotificationRecord {
  id: string;
  userId: string;
  rawId: string;
  notificationKey: string;
  contentHash: string;
  appId: FinancialAppId;
  appName: string;
  operationType: OperationType;
  transactionType: TransactionType | null;
  amount: number;
  amountCents: number;
  currency: Currency;
  merchant: string;
  date: string;
  timestamp: number;
  accountId?: string | null;
  toAccountId?: string | null;
  categoryId?: string | null;
  categoryLabel?: string | null;
  confidence: number;
  needsReview: boolean;
  status: DetectedRecordStatus;
  registeredTransactionId?: string | null;
  duplicateOfId?: string | null;
  reason?: string;
  sanitizedSummary: string;
  createdAt: string;
  processedAt?: string;
}
