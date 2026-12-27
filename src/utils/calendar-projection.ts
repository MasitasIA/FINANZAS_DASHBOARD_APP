import { toCents, fromCents } from "@/utils/money";

export interface CalendarCashflowEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  amount: number;
  type: "income" | "expense" | "card_due" | "card_closing" | "installment";
  isPaid?: boolean;
  accountId?: string;
}

export interface CalendarProjectedStep {
  eventId: string;
  date: string;
  deltaCents: number;
  projectedBalanceCents: number;
  projectedBalance: number;
  isNegativeRisk: boolean;
}

export interface CalendarProjectionSummary {
  startingBalanceCents: number;
  startingBalance: number;
  endingBalanceCents: number;
  endingBalance: number;
  minProjectedBalanceCents: number;
  minProjectedBalance: number;
  maxShortfallCents: number;
  maxShortfall: number;
  negativeRiskDates: string[];
  hasNegativeRisk: boolean;
  balanceByEventId: Record<string, CalendarProjectedStep>;
  balanceByDate: Record<string, number>; // último saldo proyectado del día (en unidades decimales)
  /** Resumen de liquidez hasta el próximo ingreso programado */
  nextIncomeDate: string | null;
  nextIncomeAmount: number;
  daysUntilNextIncome: number | null;
  expensesBeforeNextIncome: number;
  liquidityBeforeNextIncome: number;
  safeDailyAllowance: number | null;
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T12:00:00Z`).getTime();
  const b = new Date(`${toIso}T12:00:00Z`).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

/**
 * Calcula la proyección de saldo diario acumulado a partir del saldo líquido real,
 * detecta fechas con riesgo de saldo negativo y resume la liquidez hasta el próximo ingreso.
 * Evita doble conteo entre `card_due` y `installment` (las cuotas ya forman parte del resumen).
 */
export function buildCalendarProjection(
  startingBalanceCents: number,
  events: CalendarCashflowEvent[],
  todayIso: string,
): CalendarProjectionSummary {
  // Detectar tarjetas que ya tienen un evento card_due en el listado para no duplicar sus cuotas
  const cardsWithDueEvent = new Set<string>();
  for (const e of events) {
    if (e.type === "card_due" && e.accountId) {
      cardsWithDueEvent.add(e.accountId);
    }
  }

  // Solo proyectamos eventos futuros o del día actual que aún no fueron pagados
  const futurePending = events
    .filter((e) => {
      if (e.isPaid) return false;
      if (e.type === "card_closing") return false; // Cierre informativo, no mueve caja
      if (
        e.type === "installment" &&
        e.accountId &&
        cardsWithDueEvent.has(e.accountId)
      ) {
        return false; // Evitar doble conteo con el vencimiento de tarjeta
      }
      return e.date >= todayIso;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      // En el mismo día, acreditar ingresos antes de debitar egresos
      if (a.type === "income" && b.type !== "income") return -1;
      if (a.type !== "income" && b.type === "income") return 1;
      return 0;
    });

  let runningCents = Math.round(startingBalanceCents);
  let minProjectedBalanceCents = runningCents;
  const negativeDatesSet = new Set<string>();
  const balanceByEventId: Record<string, CalendarProjectedStep> = {};
  const balanceByDate: Record<string, number> = {};

  for (const ev of futurePending) {
    const amtCents = Math.max(0, toCents(ev.amount || 0));
    const deltaCents = ev.type === "income" ? amtCents : -amtCents;
    runningCents += deltaCents;

    if (runningCents < minProjectedBalanceCents) {
      minProjectedBalanceCents = runningCents;
    }
    const isNegativeRisk = runningCents < 0;
    if (isNegativeRisk) {
      negativeDatesSet.add(ev.date);
    }

    balanceByEventId[ev.id] = {
      eventId: ev.id,
      date: ev.date,
      deltaCents,
      projectedBalanceCents: runningCents,
      projectedBalance: fromCents(runningCents),
      isNegativeRisk,
    };
    balanceByDate[ev.date] = fromCents(runningCents);
  }

  // Liquidez hasta el próximo ingreso programado
  const nextIncome = futurePending.find((e) => e.type === "income") ?? null;
  let daysUntilNextIncome: number | null = null;
  let expensesBeforeNextIncomeCents = 0;

  if (nextIncome) {
    daysUntilNextIncome = diffDaysIso(todayIso, nextIncome.date);
    for (const ev of futurePending) {
      if (ev.type === "income") continue;
      if (ev.date <= nextIncome.date) {
        expensesBeforeNextIncomeCents += Math.max(0, toCents(ev.amount || 0));
      }
    }
  } else {
    for (const ev of futurePending) {
      if (ev.type !== "income") {
        expensesBeforeNextIncomeCents += Math.max(0, toCents(ev.amount || 0));
      }
    }
  }

  const liquidityBeforeNextIncomeCents =
    Math.round(startingBalanceCents) - expensesBeforeNextIncomeCents;
  const safeDailyAllowance =
    daysUntilNextIncome !== null && daysUntilNextIncome > 0
      ? fromCents(
          Math.max(
            0,
            Math.floor(liquidityBeforeNextIncomeCents / daysUntilNextIncome),
          ),
        )
      : null;

  const negativeRiskDates = Array.from(negativeDatesSet).sort();
  const maxShortfallCents =
    minProjectedBalanceCents < 0 ? Math.abs(minProjectedBalanceCents) : 0;

  return {
    startingBalanceCents: Math.round(startingBalanceCents),
    startingBalance: fromCents(Math.round(startingBalanceCents)),
    endingBalanceCents: runningCents,
    endingBalance: fromCents(runningCents),
    minProjectedBalanceCents,
    minProjectedBalance: fromCents(minProjectedBalanceCents),
    maxShortfallCents,
    maxShortfall: fromCents(maxShortfallCents),
    negativeRiskDates,
    hasNegativeRisk: negativeRiskDates.length > 0,
    balanceByEventId,
    balanceByDate,
    nextIncomeDate: nextIncome?.date ?? null,
    nextIncomeAmount: nextIncome?.amount ?? 0,
    daysUntilNextIncome,
    expensesBeforeNextIncome: fromCents(expensesBeforeNextIncomeCents),
    liquidityBeforeNextIncome: fromCents(liquidityBeforeNextIncomeCents),
    safeDailyAllowance,
  };
}
