import type { MaterialCommunityIcons } from "@expo/vector-icons";

// ─── Tipos base ─────────────────────────────────────────────────────────────

export type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export type Currency = "ARS" | "USD" | "EUR";

export type AccountType =
  | "checking"
  | "savings"
  | "investment"
  | "cash"
  | "credit";

export type TransactionType = "income" | "expense" | "transfer";

export type GoalStatus = "active" | "completed" | "paused";

// ─── Cuentas y Metas Compartidas ─────────────────────────────────────────────

export type SharedResourceType = "account" | "goal";
export type SharedRole = "owner" | "editor" | "viewer";

export interface SharedMember {
  userId: string;
  displayName: string;
  role: SharedRole;
  joinedAt?: string;
}

export interface ShareInviteResponse {
  code: string;
  resourceType: SharedResourceType;
  resourceId: string;
  role?: "editor" | "viewer";
  expiresAt: string;
}

export interface ShareJoinResponse {
  resourceType: SharedResourceType;
  resourceId: string;
  resourceName: string;
  role?: "editor" | "viewer";
}

export interface SharedAuditLog {
  id: string;
  resourceType: SharedResourceType;
  resourceId: string;
  userId: string;
  userName: string;
  action: string;
  detail?: string | null;
  details?: string | null;
  createdAt: string;
}

// ─── Account ─────────────────────────────────────────────────────────────────

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  balance: number;
  balanceCents?: number; // Balance exacto en centavos enteros
  color: string; // hex color para el avatar
  icon: IconName | string; // nombre del ícono de @expo/vector-icons
  creditLimit?: number; // Límite de crédito asignado (para tarjetas)
  creditLimitCents?: number; // Límite exacto en centavos enteros
  futureInstallmentsDebt?: number; // Cuotas futuras pendientes que consumen límite disponible
  futureInstallmentsDebtCents?: number; // Cuotas futuras pendientes en centavos enteros
  closingDay?: number; // Día del mes en que cierra el resumen (1-31)
  dueDay?: number; // Día del mes en que vence el pago (1-31)
  isShared?: boolean; // Si la cuenta está compartida con otros usuarios
  isOwner?: boolean; // Si el usuario actual es el propietario
  members?: SharedMember[]; // Miembros con acceso a la cuenta
  createdAt: string; // ISO 8601
  updatedAt: string;
}

// ─── Category ────────────────────────────────────────────────────────────────

export interface Category {
  id: string;
  userId?: string;
  name: string;
  icon: IconName | string;
  color: string;
  type: TransactionType;
  isDefault: boolean;
}

export interface CreateCategoryPayload {
  name: string;
  icon: IconName | string;
  color: string;
  type: "expense" | "income";
}

// ─── Transaction ─────────────────────────────────────────────────────────────

export interface TransactionSplit {
  categoryId: string;
  amount: number;
  amountCents: number;
  note?: string;
}

export interface TransactionEditEntry {
  editedAt: string;
  editorName: string;
  summary: string;
}

export interface Transaction {
  id: string;
  userId?: string;
  authorName?: string; // Nombre del miembro que registró el movimiento en cuenta/meta compartida
  accountId: string;
  categoryId: string;
  type: TransactionType;
  amount: number;
  amountCents?: number; // Monto exacto en centavos enteros
  currency: Currency;
  description: string;
  note?: string;
  date: string; // ISO 8601
  createdAt: string;
  updatedAt: string;
  // Para transferencias
  toAccountId?: string;
  toAmount?: number; // Monto acreditado en la moneda de destino (transferencia o meta multimoneda)
  toAmountCents?: number;
  // Vinculación con meta de ahorro
  goalId?: string;
  // Vinculación con compras en cuotas (tarjetas de crédito)
  installmentId?: string;
  installmentNumber?: number;
  installmentsTotal?: number;
  // Vinculación con pago de resumen de tarjeta
  statementId?: string;
  // Clave de idempotencia anti-duplicados
  idempotencyKey?: string;
  // Snapshot histórico de categoría eliminada
  categoryNameSnapshot?: string;
  categoryIconSnapshot?: string;
  categoryColorSnapshot?: string;
  // Etiquetas personalizadas, comprobante, división por categorías e historial de cambios
  tags?: string[];
  receiptUri?: string | null;
  splits?: TransactionSplit[];
  editHistory?: TransactionEditEntry[];
}

// ─── Savings Goal ────────────────────────────────────────────────────────────

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  targetAmountCents?: number; // Meta en centavos enteros
  currentAmount: number;
  currentAmountCents?: number; // Acumulado en centavos enteros
  currency: Currency;
  deadline?: string; // ISO 8601
  icon: IconName | string;
  color: string;
  status: GoalStatus;
  isShared?: boolean; // Si la meta está compartida con otros usuarios
  isOwner?: boolean; // Si el usuario actual es el propietario
  members?: SharedMember[]; // Miembros con acceso a la meta
  createdAt: string;
  updatedAt: string;
}

export interface GoalContributionPayload {
  accountId?: string;
  isDirectIncome?: boolean;
  categoryId?: string;
  amount: number;
  fromAmount?: number; // Monto debitado de la cuenta de origen cuando su moneda difiere de la meta
  toAmount?: number; // Monto acreditado en la meta
  note?: string;
  date?: string;
}

export interface GoalWithdrawPayload {
  accountId: string;
  amount: number;
  toAmount?: number; // Monto acreditado en la cuenta destino cuando su moneda difiere de la meta
  note?: string;
  date?: string;
}

// ─── Tarjetas de Crédito: Cuotas & Resúmenes ──────────────────────────────────

export type InstallmentStatus = "active" | "completed" | "cancelled";
export type StatementStatus =
  | "open"
  | "closed"
  | "paid_partial"
  | "paid_full"
  | "overdue";

export interface CreditCardInstallment {
  id: string;
  userId?: string;
  accountId: string;
  transactionId?: string;
  description: string;
  totalAmount: number;
  totalAmountCents: number;
  cashPrice: number;
  cashPriceCents: number;
  installmentsCount: number;
  installmentAmount: number;
  installmentAmountCents: number;
  paidInstallmentsCount?: number;
  remainingAmountCents?: number;
  firstDueDate: string; // YYYY-MM-DD
  status: InstallmentStatus;
  createdAt: string;
}

export interface StatementPayment {
  id: string;
  userId?: string;
  authorName?: string;
  statementId: string;
  accountId?: string;
  cardAccountId?: string;
  fromAccountId: string;
  fromAccountName?: string | null;
  transactionId?: string | null;
  amount: number;
  amountCents: number;
  currency: Currency;
  paymentType?: "partial" | "full" | "minimum";
  date: string;
  note?: string | null;
  createdAt: string;
}

export interface CreditCardStatement {
  id: string;
  userId?: string;
  accountId: string;
  periodStart: string; // YYYY-MM-DD
  closingDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  previousBalance: number;
  previousBalanceCents: number;
  charges: number;
  chargesCents: number;
  installments: number;
  installmentsCents: number;
  interest: number;
  interestCents: number;
  totalDue: number;
  totalDueCents: number;
  minimumDue: number;
  minimumDueCents: number;
  paidAmount: number;
  paidAmountCents: number;
  status: StatementStatus;
  payments?: StatementPayment[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateInstallmentPayload {
  accountId: string;
  description: string;
  totalAmount: number;
  cashPrice?: number;
  installmentsCount: number;
  firstDueDate?: string;
  categoryId?: string;
}

export interface PrepayInstallmentPayload {
  installmentsToPrepay: number | "all";
  fromAccountId?: string;
  fromAmount?: number;
  date?: string;
  note?: string;
}

export interface PrepayInstallmentResponse {
  installment: CreditCardInstallment;
  prepaidCount: number;
  prepaidAmount: number;
  prepaidAmountCents: number;
}

export interface PayStatementPayload {
  amount: number;
  fromAccountId: string; // Cuenta de débito/efectivo de donde sale el pago
  fromAmount?: number; // Monto en la moneda de la cuenta origen cuando difiere de la tarjeta
  date?: string;
  note?: string;
  idempotencyKey?: string;
}

// ─── Presupuestos Inteligentes (Mensuales y Semanales) ───────────────────────

export type BudgetPeriod = "monthly" | "weekly";

export interface Budget {
  id: string;
  userId?: string;
  categoryId: string;
  categoryName?: string;
  categoryIcon?: string;
  categoryColor?: string;
  currency: Currency;
  period?: BudgetPeriod;
  amount: number;
  amountCents: number;
  spentAmount?: number;
  spentAmountCents?: number;
  previousSpentAmount?: number;
  previousSpentAmountCents?: number;
  historicalAvgAmount?: number;
  historicalAvgCents?: number;
  momChangePercent?: number | null;
  percentage?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SetBudgetPayload {
  categoryId: string;
  currency?: Currency;
  period?: BudgetPeriod;
  amount: number;
}

// ─── Patrimonio e Inversiones ────────────────────────────────────────────────

export type NetWorthItemKind = "asset" | "liability" | "investment";

export interface NetWorthItem {
  id: string;
  userId?: string;
  kind: NetWorthItemKind;
  name: string;
  category: string;
  ticker?: string | null;
  quantity?: number | null;
  avgCost?: number | null;
  avgCostCents?: number | null;
  currentValue: number;
  currentValueCents: number;
  currency: Currency;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NetWorthSnapshot {
  id: string;
  snapshotDate: string; // YYYY-MM-DD
  baseCurrency: Currency;
  totalAssets: number;
  totalAssetsCents: number;
  totalLiabilities: number;
  totalLiabilitiesCents: number;
  netWorth: number;
  netWorthCents: number;
  usdRate?: number | null;
  eurRate?: number | null;
  createdAt: string;
}

// ─── Reportes ────────────────────────────────────────────────────────────────

export interface MonthlyReport {
  month: number; // 1-12
  year: number;
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  byCategory: CategorySummary[]; // Para retrocompatibilidad (gastos)
  byExpenseCategory: CategorySummary[]; // Rubros de gastos
  byIncomeCategory: CategorySummary[]; // Rubros de ingresos
}

export interface AnnualReport {
  year: number;
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  savingsRate?: number;
  byExpenseCategory: CategorySummary[]; // Rubros de gastos anuales
  byIncomeCategory: CategorySummary[]; // Rubros de ingresos anuales
  monthlyBreakdown: MonthlyBreakdownItem[]; // Evolución mes a mes
}

export interface MonthlyBreakdownItem {
  month: number; // 1-12
  monthName: string; // Ene, Feb, ...
  income: number;
  expense: number;
  net: number;
}

export interface CategorySummary {
  categoryId: string;
  categoryName: string;
  categoryIcon: IconName | string;
  categoryColor: string;
  total: number;
  transactionCount: number;
  percentage: number;
}

export interface SystemStats {
  activeUsers: number;
  totalAccounts: number;
  totalTransactions: number;
  totalGoals: number;
  dbSizeBytes: number;
  dbQuotaBytes: number;
  serverTime?: string;
  serverTimeFormatted?: string;
  serverTimezone?: string;
}

// ─── Gastos Automáticos / Recurrentes ────────────────────────────────────────

export type RecurringFrequency = "monthly" | "yearly" | "weekly";
export type RecurringItemType = "expense" | "income";

export interface RecurringExpense {
  id: string;
  type: RecurringItemType; // 'expense' (gasto automático) | 'income' (ingreso automático)
  name: string; // Nombre (ej. "Netflix", "Alquiler", "Sueldo", "Honorarios")
  amount: number; // Monto fijado base
  amountCents?: number; // Monto fijado en centavos enteros
  currency: Currency;
  accountId: string; // Cuenta donde se descuenta o acredita
  accountName?: string;
  accountColor?: string;
  categoryId: string;
  dueDate: string; // Fecha de cobro / pago (YYYY-MM-DD)
  dueDay: number; // Día del mes (1-31)
  frequency: RecurringFrequency;
  isVariable: boolean; // false = monto fijo (descuenta/acredita solo), true = monto variable (pregunta a la hora del usuario)
  icon: IconName | string;
  color: string;
  isActive: boolean;
  lastPaidDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringApplyPayload {
  amount?: number; // Monto real del mes (si varió respecto al monto fijado)
  updateBaseAmount?: boolean; // Si true, actualiza también el monto fijado para futuros meses
  note?: string;
}

export type ThemeMode = "light" | "dark";
export type AccentTheme =
  | "crimson"
  | "ocean"
  | "emerald"
  | "violet"
  | "amber"
  | "rose";

export interface SimulatorCloudData {
  currency: Currency;
  dollarType: "oficial" | "bolsa" | "blue";
  customUsdRate: number | null;
  customEurRate: number | null;
  incomes: {
    id: string;
    sourceId?: string;
    name: string;
    amount: number;
    currency?: Currency;
    enabled: boolean;
    color: string;
  }[];
  expenses: {
    id: string;
    sourceId?: string;
    name: string;
    amount: number;
    currency?: Currency;
    enabled: boolean;
    tag?: "fixed" | "variable" | "savings";
    color: string;
  }[];
  updatedAt?: string;
}

export interface UserSettings {
  userId: string;
  reminderTime: string; // Hora preferida del usuario "HH:mm" (ej: "09:00")
  theme: ThemeMode; // Modo claro/oscuro elegido por el usuario (por defecto "light")
  accentTheme?: AccentTheme; // Paleta de colores elegida por el usuario (por defecto "crimson")
  baseCurrency?: Currency; // Moneda base consolidada para Patrimonio Neto
  simulatorData?: SimulatorCloudData | null; // Presupuesto simulado sincronizado en la nube
  updatedAt: string;
}

/** Campos editables de user_settings (se envía solo lo que cambia) */
export type UserSettingsPatch = Partial<
  Pick<
    UserSettings,
    "reminderTime" | "theme" | "accentTheme" | "baseCurrency" | "simulatorData"
  >
>;

export interface RecurringProcessResult {
  appliedFixed: RecurringExpense[];
  dueVariable: RecurringExpense[];
  settings: UserSettings;
}

// ─── API Response ─────────────────────────────────────────────────────────────

export interface ApiResponse<T> {
  data: T;
  success: boolean;
  error?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  hasNextPage: boolean;
}
