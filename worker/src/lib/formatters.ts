import type { D1DatabaseType } from "../types";

export function toCamelCaseAccount(row: any) {
  if (!row) return null;
  const balanceCents =
    row.balance_cents != null
      ? row.balance_cents
      : Math.round((row.balance ?? 0) * 100);
  const creditLimitCents =
    row.credit_limit_cents != null
      ? row.credit_limit_cents
      : row.credit_limit != null
        ? Math.round(row.credit_limit * 100)
        : undefined;
  const futureInstallmentsDebtCents =
    row.future_installments_cents != null
      ? Math.max(0, Math.round(Number(row.future_installments_cents)))
      : undefined;

  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    balance: balanceCents / 100,
    balanceCents,
    color: row.color,
    icon: row.icon,
    creditLimit:
      creditLimitCents != null ? creditLimitCents / 100 : row.credit_limit,
    creditLimitCents,
    futureInstallmentsDebt:
      futureInstallmentsDebtCents != null
        ? futureInstallmentsDebtCents / 100
        : undefined,
    futureInstallmentsDebtCents,
    closingDay: row.closing_day,
    dueDay: row.due_day,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseJsonArraySafe<T = any>(raw: unknown): T[] | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function toCamelCaseTransaction(row: any) {
  if (!row) return null;
  const amountCents =
    row.amount_cents != null && row.amount_cents !== 0
      ? Number(row.amount_cents)
      : Math.round((Number(row.amount) || 0) * 100);

  const toAmountCents =
    row.to_amount_cents != null && row.to_amount_cents !== 0
      ? Number(row.to_amount_cents)
      : row.to_amount != null
        ? Math.round(Number(row.to_amount) * 100)
        : undefined;

  return {
    id: row.id,
    userId: row.user_id ?? undefined,
    authorName: row.author_name ?? undefined,
    accountId: row.account_id,
    categoryId: row.category_id,
    categoryNameSnapshot: row.category_name_snapshot ?? undefined,
    categoryIconSnapshot: row.category_icon_snapshot ?? undefined,
    categoryColorSnapshot: row.category_color_snapshot ?? undefined,
    type: row.type,
    amount: amountCents / 100,
    amountCents,
    currency: row.currency,
    description: row.description,
    note: row.note,
    date: row.date,
    toAccountId: row.to_account_id,
    toAmount: toAmountCents != null ? toAmountCents / 100 : undefined,
    toAmountCents,
    goalId: row.goal_id,
    installmentId: row.installment_id ?? undefined,
    installmentNumber: row.installment_number ?? undefined,
    installmentsTotal: row.installments_total ?? undefined,
    statementId: row.statement_id ?? undefined,
    idempotencyKey: row.idempotency_key ?? undefined,
    tags: parseJsonArraySafe<string>(row.tags),
    receiptUri: row.receipt_uri ?? null,
    splits: parseJsonArraySafe(row.splits),
    editHistory: parseJsonArraySafe(row.edit_history),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toCamelCaseInstallment(row: any) {
  if (!row) return null;
  const totalAmountCents =
    row.total_amount_cents != null
      ? row.total_amount_cents
      : Math.round((row.total_amount ?? 0) * 100);
  const cashPriceCents =
    row.cash_price_cents != null
      ? row.cash_price_cents
      : Math.round((row.cash_price ?? row.total_amount ?? 0) * 100);
  const installmentAmountCents =
    row.installment_amount_cents != null
      ? row.installment_amount_cents
      : Math.round((row.installment_amount ?? 0) * 100);

  return {
    id: row.id,
    userId: row.user_id ?? undefined,
    accountId: row.account_id,
    transactionId: row.transaction_id ?? undefined,
    description: row.description,
    totalAmount: totalAmountCents / 100,
    totalAmountCents,
    cashPrice: cashPriceCents / 100,
    cashPriceCents,
    installmentsCount: row.installments_count,
    installmentAmount: installmentAmountCents / 100,
    installmentAmountCents,
    paidInstallmentsCount: row.paid_installments_count ?? 0,
    remainingAmountCents: row.remaining_amount_cents ?? totalAmountCents,
    firstDueDate: row.first_due_date,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function toCamelCaseStatementPayment(row: any) {
  if (!row) return null;
  const amountCents = Number(row.amount_cents ?? 0);
  return {
    id: row.id,
    statementId: row.statement_id,
    accountId: row.account_id,
    fromAccountId: row.from_account_id,
    fromAccountName: row.from_account_name ?? undefined,
    transactionId: row.transaction_id ?? undefined,
    userId: row.user_id,
    authorName: row.author_name ?? undefined,
    amount: amountCents / 100,
    amountCents,
    currency: row.currency || "ARS",
    paymentType: row.payment_type ?? undefined,
    date: row.date,
    note: row.note ?? undefined,
    createdAt: row.created_at,
  };
}

export function toCamelCaseStatement(row: any, payments?: any[]) {
  if (!row) return null;
  const prevCents = Number(row.previous_balance_cents ?? 0);
  const chargesCents = Number(row.charges_cents ?? 0);
  const instCents = Number(row.installments_cents ?? 0);
  const interestCents = Number(row.interest_cents ?? 0);
  const totalDueCents = Number(row.total_due_cents ?? 0);
  const minDueCents = Number(row.minimum_due_cents ?? 0);
  const paidCents = Number(row.paid_amount_cents ?? 0);

  return {
    id: row.id,
    userId: row.user_id ?? undefined,
    accountId: row.account_id,
    periodStart: row.period_start,
    closingDate: row.closing_date,
    dueDate: row.due_date,
    previousBalance: prevCents / 100,
    previousBalanceCents: prevCents,
    charges: chargesCents / 100,
    chargesCents,
    installments: instCents / 100,
    installmentsCents: instCents,
    interest: interestCents / 100,
    interestCents,
    totalDue: totalDueCents / 100,
    totalDueCents,
    minimumDue: minDueCents / 100,
    minimumDueCents: minDueCents,
    paidAmount: paidCents / 100,
    paidAmountCents: paidCents,
    status: row.status,
    payments: payments ? payments.map(toCamelCaseStatementPayment) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toCamelCaseBudget(row: any) {
  if (!row) return null;
  const amountCents =
    row.amount_cents != null
      ? Number(row.amount_cents)
      : Math.round((Number(row.amount) || 0) * 100);
  const spentCents = Number(row.spent_amount_cents ?? 0);
  const prevSpentCents = Number(row.prev_spent_amount_cents ?? 0);
  const hist3mTotalCents = Number(row.hist_3m_total_cents ?? 0);
  const period = row.period === "weekly" ? "weekly" : "monthly";
  const historicalAvgCents =
    hist3mTotalCents > 0
      ? Math.round(hist3mTotalCents / (period === "weekly" ? 12 : 3))
      : 0;
  const pct =
    amountCents > 0 ? Math.round((spentCents / amountCents) * 100) : 0;
  const momChangePercent =
    prevSpentCents > 0
      ? Math.round(((spentCents - prevSpentCents) / prevSpentCents) * 100)
      : spentCents > 0
        ? 100
        : 0;

  return {
    id: row.id,
    userId: row.user_id ?? undefined,
    categoryId: row.category_id,
    categoryName: row.category_name ?? undefined,
    categoryIcon: row.category_icon ?? undefined,
    categoryColor: row.category_color ?? undefined,
    currency: row.currency,
    period,
    amount: amountCents / 100,
    amountCents,
    spentAmount: spentCents / 100,
    spentAmountCents: spentCents,
    previousSpentAmount: prevSpentCents / 100,
    previousSpentAmountCents: prevSpentCents,
    historicalAvgAmount: historicalAvgCents / 100,
    historicalAvgCents,
    momChangePercent,
    percentage: pct,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toCamelCaseGoal(row: any) {
  if (!row) return null;
  const targetAmountCents =
    row.target_amount_cents != null
      ? row.target_amount_cents
      : Math.round((row.target_amount ?? 0) * 100);
  const currentAmountCents =
    row.current_amount_cents != null
      ? row.current_amount_cents
      : Math.round((row.current_amount ?? 0) * 100);

  return {
    id: row.id,
    name: row.name,
    targetAmount: targetAmountCents / 100,
    targetAmountCents,
    currentAmount: currentAmountCents / 100,
    currentAmountCents,
    currency: row.currency,
    deadline: row.deadline,
    icon: row.icon,
    color: row.color,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toCamelCaseCategory(row: any) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id ?? undefined,
    name: row.name,
    icon: row.icon,
    color: row.color,
    type: row.type,
    isDefault: Boolean(row.is_default) || !row.user_id,
  };
}

export function toCamelCaseRecurringExpense(row: any) {
  if (!row) return null;
  const amountCents =
    row.amount_cents != null
      ? row.amount_cents
      : Math.round((row.amount ?? 0) * 100);

  return {
    id: row.id,
    type: row.type === "income" ? "income" : "expense",
    name: row.name,
    amount: amountCents / 100,
    amountCents,
    currency: row.currency,
    accountId: row.account_id,
    accountName: row.account_name ?? undefined,
    accountColor: row.account_color ?? undefined,
    categoryId: row.category_id,
    dueDate: row.due_date,
    dueDay: row.due_day,
    frequency: row.frequency,
    isVariable: Boolean(row.is_variable),
    icon: row.icon,
    color: row.color,
    isActive: Boolean(row.is_active),
    lastPaidDate: row.last_paid_date ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function enrichResourcesWithShared(
  db: D1DatabaseType,
  resourceType: "account" | "goal",
  rows: any[],
  currentUserId: string,
  mapper: (r: any) => any,
): Promise<any[]> {
  if (!rows || rows.length === 0) return [];
  const ids = rows.map((r) => r.id).filter(Boolean);
  if (ids.length === 0) return [];

  const placeholders = ids.map(() => "?").join(", ");
  const membersRes = await db
    .prepare(
      `SELECT resource_id, user_id, display_name, role, created_at
       FROM shared_members
       WHERE resource_type = ? AND resource_id IN (${placeholders})
       ORDER BY role DESC, created_at ASC`,
    )
    .bind(resourceType, ...ids)
    .all();

  const membersByResource = new Map<string, any[]>();
  for (const m of (membersRes.results || []) as any[]) {
    const list = membersByResource.get(m.resource_id) || [];
    list.push({
      userId: m.user_id,
      displayName: m.display_name || "Usuario",
      role: m.role === "owner" ? "owner" : m.role === "viewer" ? "viewer" : "editor",
      joinedAt: m.created_at,
    });
    membersByResource.set(m.resource_id, list);
  }

  return rows.map((row) => {
    const base = mapper(row);
    const members = membersByResource.get(row.id) || [];
    const isOwner = row.user_id === currentUserId;
    const isShared = members.length > 1 || !isOwner;
    return {
      ...base,
      isOwner,
      isShared,
      members,
    };
  });
}

export function generateShareInviteCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `UNPO-${suffix}`;
}

/**
 * Reparte un monto total en centavos enteros entre N cuotas sin perder centavos de resto.
 * Asigna cualquier centavo sobrante a las primeras cuotas (estándar bancario).
 */
export function splitInstallmentsCents(
  totalCents: number,
  count: number,
): number[] {
  if (count <= 0) return [];
  if (count === 1) return [Math.round(totalCents)];
  const total = Math.round(totalCents);
  const base = Math.floor(total / count);
  const remainder = total - base * count;
  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    result.push(base + (i < remainder ? 1 : 0));
  }
  return result;
}

export function computeNextDueDate(
  currentDueDate: string,
  dueDay: number,
  frequency: string,
  referenceToday: string,
): string {
  const safeStart = /^\d{4}-\d{2}-\d{2}$/.test(currentDueDate)
    ? currentDueDate
    : referenceToday;
  const [yStr, mStr, dStr] = safeStart.split("-");
  let year = parseInt(yStr, 10) || new Date().getUTCFullYear();
  let month = parseInt(mStr, 10) || new Date().getUTCMonth() + 1;
  let day = parseInt(dStr, 10) || 1;
  const targetDay = Math.min(31, Math.max(1, dueDay || day));

  const advanceOnce = () => {
    if (frequency === "weekly") {
      const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
      dt.setUTCDate(dt.getUTCDate() + 7);
      year = dt.getUTCFullYear();
      month = dt.getUTCMonth() + 1;
      day = dt.getUTCDate();
    } else if (frequency === "yearly") {
      year += 1;
      const maxDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
      day = Math.min(targetDay, maxDays);
    } else {
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
      const maxDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
      day = Math.min(targetDay, maxDays);
    }
  };

  advanceOnce();
  let safety = 0;
  let formatted = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  while (formatted <= referenceToday && safety < 36) {
    advanceOnce();
    formatted = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    safety += 1;
  }
  return formatted;
}
