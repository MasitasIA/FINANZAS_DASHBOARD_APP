import type { Account, Currency, RecurringExpense, SavingsGoal } from "@/types";
import { toCents, fromCents } from "@/utils/money";

export interface CurrencyFinancialMetrics {
  currency: Currency;
  /** Efectivo positivo en cuentas no crediticias (centavos) */
  realCashCents: number;
  /** Saldo líquido real en cuentas (efectivo positivo - descubiertos + saldo a favor en tarjetas) */
  realBalanceCents: number;
  /** Deuda en descubiertos de cuentas no crediticias (centavos, >= 0) */
  negativeAccountsDebtCents: number;
  /** Deuda ya devengada en tarjetas de crédito (balance < 0, centavos >= 0) */
  creditCardBilledDebtCents: number;
  /** Saldo a favor en tarjetas de crédito (balance > 0, centavos >= 0) */
  creditCardPositiveCents: number;
  /** Cuotas futuras aún no devengadas en tarjetas de crédito (centavos >= 0) */
  futureInstallmentsDebtCents: number;
  /** Deuda inmediata total (tarjetas devengadas + descubiertos) */
  immediateDebtCents: number;
  /** Deuda total incluyendo cuotas futuras comprometidas */
  totalDebtWithInstallmentsCents: number;
  /** Total reservado en metas de ahorro (activas, completadas y pausadas con fondos) */
  reservedGoalsCents: number;
  /** Gastos recurrentes pendientes de pago en el mes en curso */
  pendingRecurringExpensesCents: number;
  /** Total comprometido del mes (recurrentes pendientes + deuda devengada de tarjetas) */
  committedCents: number;
  /** Dinero realmente disponible para gastar libremente: max(0, realCash - committed) */
  availableCents: number;
  /** Patrimonio neto actual: realBalance + reservedGoals - creditCardBilledDebt */
  netWorthCents: number;
  /** Patrimonio neto proyectado descontando cuotas futuras */
  netWorthAfterInstallmentsCents: number;

  // Valores en unidades decimales (derivados siempre de centavos)
  realCash: number;
  realBalance: number;
  negativeAccountsDebt: number;
  creditCardBilledDebt: number;
  futureInstallmentsDebt: number;
  immediateDebt: number;
  totalDebtWithInstallments: number;
  reservedGoals: number;
  pendingRecurringExpenses: number;
  committed: number;
  available: number;
  netWorth: number;
  netWorthAfterInstallments: number;
}

export function getAccountBalanceCents(acc: Account): number {
  if (typeof acc.balanceCents === "number" && Number.isFinite(acc.balanceCents)) {
    return Math.round(acc.balanceCents);
  }
  return toCents(acc.balance || 0);
}

export function getAccountFutureInstallmentsCents(acc: Account): number {
  if (
    typeof acc.futureInstallmentsDebtCents === "number" &&
    Number.isFinite(acc.futureInstallmentsDebtCents)
  ) {
    return Math.max(0, Math.round(acc.futureInstallmentsDebtCents));
  }
  return Math.max(0, toCents(acc.futureInstallmentsDebt || 0));
}

export function getGoalCurrentCents(goal: SavingsGoal): number {
  if (
    typeof goal.currentAmountCents === "number" &&
    Number.isFinite(goal.currentAmountCents)
  ) {
    return Math.max(0, Math.round(goal.currentAmountCents));
  }
  return Math.max(0, toCents(goal.currentAmount || 0));
}

export function getRecurringAmountCents(rec: RecurringExpense): number {
  if (typeof rec.amountCents === "number" && Number.isFinite(rec.amountCents)) {
    return Math.max(0, Math.round(rec.amountCents));
  }
  return Math.max(0, toCents(rec.amount || 0));
}

/**
 * Fuente única de verdad para todos los cálculos de Patrimonio Neto, Saldo Real,
 * Disponible, Reservado, Comprometido y Deudas por moneda.
 * Opera 100% en centavos enteros para eliminar errores IEEE 754.
 */
export function computeCurrencyMetrics(
  currency: Currency,
  accounts: Account[],
  goals: SavingsGoal[],
  recurringExpenses: RecurringExpense[] = [],
  referenceDate: Date = new Date(),
): CurrencyFinancialMetrics {
  const currentMonthPrefix = `${referenceDate.getFullYear()}-${String(
    referenceDate.getMonth() + 1,
  ).padStart(2, "0")}`;

  let realCashCents = 0;
  let negativeAccountsDebtCents = 0;
  let creditCardBilledDebtCents = 0;
  let creditCardPositiveCents = 0;
  let futureInstallmentsDebtCents = 0;

  for (const acc of accounts) {
    if ((acc.currency || "ARS") !== currency) continue;
    const balCents = getAccountBalanceCents(acc);
    if (acc.type === "credit") {
      if (balCents < 0) {
        creditCardBilledDebtCents += Math.abs(balCents);
      } else if (balCents > 0) {
        creditCardPositiveCents += balCents;
      }
      futureInstallmentsDebtCents += getAccountFutureInstallmentsCents(acc);
    } else {
      if (balCents >= 0) {
        realCashCents += balCents;
      } else {
        negativeAccountsDebtCents += Math.abs(balCents);
      }
    }
  }

  let reservedGoalsCents = 0;
  for (const g of goals) {
    if ((g.currency || "ARS") !== currency) continue;
    reservedGoalsCents += getGoalCurrentCents(g);
  }

  let pendingRecurringExpensesCents = 0;
  for (const r of recurringExpenses) {
    if (!r.isActive || r.type !== "expense") continue;
    if ((r.currency || "ARS") !== currency) continue;
    const dueInCurrentMonth =
      typeof r.dueDate === "string" &&
      r.dueDate.startsWith(currentMonthPrefix);
    const alreadyPaidThisMonth =
      typeof r.lastPaidDate === "string" &&
      r.lastPaidDate.startsWith(currentMonthPrefix);
    if (dueInCurrentMonth && !alreadyPaidThisMonth) {
      pendingRecurringExpensesCents += getRecurringAmountCents(r);
    }
  }

  const immediateDebtCents =
    creditCardBilledDebtCents + negativeAccountsDebtCents;
  const totalDebtWithInstallmentsCents =
    immediateDebtCents + futureInstallmentsDebtCents;
  const committedCents =
    pendingRecurringExpensesCents + creditCardBilledDebtCents;
  const availableCents = Math.max(0, realCashCents - committedCents);
  const realBalanceCents =
    realCashCents - negativeAccountsDebtCents + creditCardPositiveCents;
  const netWorthCents =
    realBalanceCents + reservedGoalsCents - creditCardBilledDebtCents;
  const netWorthAfterInstallmentsCents =
    netWorthCents - futureInstallmentsDebtCents;

  return {
    currency,
    realCashCents,
    realBalanceCents,
    negativeAccountsDebtCents,
    creditCardBilledDebtCents,
    creditCardPositiveCents,
    futureInstallmentsDebtCents,
    immediateDebtCents,
    totalDebtWithInstallmentsCents,
    reservedGoalsCents,
    pendingRecurringExpensesCents,
    committedCents,
    availableCents,
    netWorthCents,
    netWorthAfterInstallmentsCents,

    realCash: fromCents(realCashCents),
    realBalance: fromCents(realBalanceCents),
    negativeAccountsDebt: fromCents(negativeAccountsDebtCents),
    creditCardBilledDebt: fromCents(creditCardBilledDebtCents),
    futureInstallmentsDebt: fromCents(futureInstallmentsDebtCents),
    immediateDebt: fromCents(immediateDebtCents),
    totalDebtWithInstallments: fromCents(totalDebtWithInstallmentsCents),
    reservedGoals: fromCents(reservedGoalsCents),
    pendingRecurringExpenses: fromCents(pendingRecurringExpensesCents),
    committed: fromCents(committedCents),
    available: fromCents(availableCents),
    netWorth: fromCents(netWorthCents),
    netWorthAfterInstallments: fromCents(netWorthAfterInstallmentsCents),
  };
}

/**
 * Convierte un monto en centavos de `fromCurrency` a `toCurrency` usando las tasas contra ARS
 * (ej: `{ ARS: 1, USD: 1200, EUR: 1300 }`).
 */
export function convertCentsBetweenCurrencies(
  cents: number,
  fromCurrency: Currency,
  toCurrency: Currency,
  arsPerUnit: Record<Currency, number>,
): number {
  if (fromCurrency === toCurrency || cents === 0) return Math.round(cents);
  const fromRate = arsPerUnit[fromCurrency] || 1;
  const toRate = arsPerUnit[toCurrency] || 1;
  if (toRate <= 0) return Math.round(cents);
  return Math.round((cents * fromRate) / toRate);
}
