import type { Account, CreditCardInstallment } from "@/types";
import { toCents, fromCents, splitInstallments } from "@/utils/money";

export interface InstallmentSimulationInput {
  cashPrice: number;
  totalFinanced: number;
  installmentsCount: number;
  /** Inflación mensual estimada en % (ej. 3.5 para 3.5% mensual) para comparar valor real */
  monthlyInflationPct?: number;
  /** Límite disponible actual de la tarjeta (opcional) */
  currentAvailableLimit?: number;
}

export interface InstallmentSimulationResult {
  cashPriceCents: number;
  totalFinancedCents: number;
  installmentsCount: number;
  scheduleCents: number[];
  firstInstallment: number;
  surchargeCents: number;
  surcharge: number;
  surchargePercent: number;
  /** Tasa efectiva mensual implícita (%) */
  implicitMonthlyRatePct: number;
  /** Tasa efectiva anual implícita (TEA %) */
  implicitTeaPct: number;
  /** Valor presente ajustado por inflación de todas las cuotas */
  presentValueCents: number;
  presentValue: number;
  /** Si el valor presente es menor al precio contado, conviene financiar */
  financingBeatsCash: boolean;
  /** Límite disponible restante luego de la compra (si se proveyó límite) */
  remainingLimitAfterPurchase: number | null;
  exceedsLimit: boolean;
}

/**
 * Resuelve la tasa efectiva mensual (TIR) de una compra en cuotas usando bisección numérica.
 * Busca r tal que sum_{k=1..N} cuota / (1 + r)^k = cashPrice.
 */
function solveMonthlyIrr(
  cashPriceCents: number,
  installmentCents: number,
  n: number,
): number {
  if (cashPriceCents <= 0 || installmentCents <= 0 || n <= 1) return 0;
  if (installmentCents * n <= cashPriceCents) return 0;

  let low = 0;
  let high = 2.0; // 200% mensual techo
  for (let iter = 0; iter < 50; iter++) {
    const mid = (low + high) / 2;
    let pv = 0;
    for (let k = 1; k <= n; k++) {
      pv += installmentCents / Math.pow(1 + mid, k);
    }
    if (pv > cashPriceCents) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return (low + high) / 2;
}

/**
 * Simula el costo financiero real de una compra en cuotas antes de registrarla.
 */
export function simulateInstallmentPurchase(
  input: InstallmentSimulationInput,
): InstallmentSimulationResult {
  const cashPriceCents = Math.max(0, toCents(input.cashPrice || 0));
  const totalFinancedCents = Math.max(
    cashPriceCents,
    toCents(input.totalFinanced || input.cashPrice || 0),
  );
  const count = Math.max(1, Math.min(60, Math.trunc(input.installmentsCount || 1)));
  const scheduleCents = splitInstallments(totalFinancedCents, count);
  const firstInstallmentCents = scheduleCents[0] ?? 0;

  const surchargeCents = Math.max(0, totalFinancedCents - cashPriceCents);
  const surchargePercent =
    cashPriceCents > 0
      ? Math.round((surchargeCents / cashPriceCents) * 10000) / 100
      : 0;

  const monthlyIrr = solveMonthlyIrr(
    cashPriceCents,
    totalFinancedCents / count,
    count,
  );
  const implicitMonthlyRatePct = Math.round(monthlyIrr * 10000) / 100;
  const implicitTeaPct =
    Math.round((Math.pow(1 + monthlyIrr, 12) - 1) * 10000) / 100;

  const infRate = Math.max(0, Number(input.monthlyInflationPct || 0)) / 100;
  let pvFloat = 0;
  for (let k = 1; k <= count; k++) {
    const cuota = scheduleCents[k - 1] ?? 0;
    pvFloat += cuota / Math.pow(1 + infRate, k);
  }
  const presentValueCents = Math.round(pvFloat);
  const financingBeatsCash =
    infRate > 0 && count > 1 && presentValueCents < cashPriceCents;

  let remainingLimitAfterPurchase: number | null = null;
  let exceedsLimit = false;
  if (
    typeof input.currentAvailableLimit === "number" &&
    Number.isFinite(input.currentAvailableLimit)
  ) {
    const availCents = toCents(input.currentAvailableLimit);
    const remCents = availCents - totalFinancedCents;
    remainingLimitAfterPurchase = fromCents(remCents);
    exceedsLimit = remCents < 0;
  }

  return {
    cashPriceCents,
    totalFinancedCents,
    installmentsCount: count,
    scheduleCents,
    firstInstallment: fromCents(firstInstallmentCents),
    surchargeCents,
    surcharge: fromCents(surchargeCents),
    surchargePercent,
    implicitMonthlyRatePct,
    implicitTeaPct,
    presentValueCents,
    presentValue: fromCents(presentValueCents),
    financingBeatsCash,
    remainingLimitAfterPurchase,
    exceedsLimit,
  };
}

export interface MonthlyCardProjectionItem {
  monthKey: string; // YYYY-MM
  monthLabel: string;
  installmentsDueCents: number;
  installmentsDue: number;
  remainingFutureDebtCents: number;
  remainingFutureDebt: number;
  projectedAvailableLimitCents: number;
  projectedAvailableLimit: number;
}

const SHORT_MONTHS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

/**
 * Proyecta mes a mes la deuda comprometida en cuotas y la liberación progresiva
 * del límite disponible de una tarjeta de crédito para los próximos `monthsAhead` meses.
 */
export function projectCreditCardMonths(
  card: Pick<Account, "creditLimit" | "creditLimitCents" | "balance" | "balanceCents">,
  activeInstallments: CreditCardInstallment[],
  monthsAhead = 6,
  referenceDate: Date = new Date(),
): MonthlyCardProjectionItem[] {
  const limitCents =
    card.creditLimitCents ?? toCents(card.creditLimit || 0);
  const balCents = card.balanceCents ?? toCents(card.balance || 0);
  const currentDebtCents = balCents < 0 ? Math.abs(balCents) : 0;

  const active = activeInstallments.filter((i) => i.status === "active");
  const baseYear = referenceDate.getFullYear();
  const baseMonth0 = referenceDate.getMonth();

  const items: MonthlyCardProjectionItem[] = [];

  for (let offset = 1; offset <= monthsAhead; offset++) {
    const totalM = baseMonth0 + offset;
    const y = baseYear + Math.floor(totalM / 12);
    const m0 = totalM % 12;
    const monthKey = `${y}-${String(m0 + 1).padStart(2, "0")}`;
    const monthLabel = `${SHORT_MONTHS[m0]} ${String(y).slice(-2)}`;

    let monthDueCents = 0;
    let remainingAfterThisMonthCents = 0;

    for (const plan of active) {
      const paidCount = plan.paidInstallmentsCount ?? 0;
      const remainingCount = Math.max(0, plan.installmentsCount - paidCount);
      if (remainingCount <= 0) continue;

      const cuotaCents =
        plan.installmentAmountCents ?? toCents(plan.installmentAmount || 0);

      if (offset <= remainingCount) {
        monthDueCents += cuotaCents;
        const leftAfter = remainingCount - offset;
        remainingAfterThisMonthCents += leftAfter * cuotaCents;
      }
    }

    // Al asumir que el usuario paga los vencimientos al día, el límite disponible se libera a medida que bajan las cuotas futuras
    const projectedOccupied =
      offset === 1
        ? currentDebtCents + remainingAfterThisMonthCents + monthDueCents
        : remainingAfterThisMonthCents + monthDueCents;
    const projectedAvailableLimitCents = Math.max(
      0,
      limitCents - projectedOccupied,
    );

    items.push({
      monthKey,
      monthLabel,
      installmentsDueCents: monthDueCents,
      installmentsDue: fromCents(monthDueCents),
      remainingFutureDebtCents: remainingAfterThisMonthCents,
      remainingFutureDebt: fromCents(remainingAfterThisMonthCents),
      projectedAvailableLimitCents,
      projectedAvailableLimit: fromCents(projectedAvailableLimitCents),
    });
  }

  return items;
}

export interface StatementPaymentSimulation {
  totalDue: number;
  payAmount: number;
  remainingBalance: number;
  isFullPayment: boolean;
  isBelowMinimum: boolean;
  estimatedNextMonthInterest: number;
  estimatedNextMonthTotal: number;
}

/**
 * Simula el impacto financiero de un pago parcial vs pago total de un resumen de tarjeta.
 */
export function simulateStatementPayment(
  totalDue: number,
  minimumDue: number,
  payAmount: number,
  monthlyInterestRatePct = 8.5,
): StatementPaymentSimulation {
  const totalCents = Math.max(0, toCents(totalDue || 0));
  const minCents = Math.max(0, toCents(minimumDue || 0));
  const payCents = Math.max(0, toCents(payAmount || 0));

  const remainingCents = Math.max(0, totalCents - payCents);
  const isFullPayment = remainingCents === 0;
  const isBelowMinimum = !isFullPayment && payCents < minCents;
  const interestCents = isFullPayment
    ? 0
    : Math.round(remainingCents * (Math.max(0, monthlyInterestRatePct) / 100));

  return {
    totalDue: fromCents(totalCents),
    payAmount: fromCents(payCents),
    remainingBalance: fromCents(remainingCents),
    isFullPayment,
    isBelowMinimum,
    estimatedNextMonthInterest: fromCents(interestCents),
    estimatedNextMonthTotal: fromCents(remainingCents + interestCents),
  };
}
