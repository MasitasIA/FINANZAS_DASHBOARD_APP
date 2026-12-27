import type { Budget, Currency } from "@/types";
import { toCents, fromCents } from "@/utils/money";

export type PredictiveRiskLevel = "safe" | "warning" | "danger";

export interface BudgetBurnRateAnalysis {
  budgetId: string;
  categoryName: string;
  period: "monthly" | "weekly";
  daysElapsed: number;
  totalDaysInPeriod: number;
  daysRemaining: number;
  dailyBurnRateCents: number;
  projectedTotalCents: number;
  projectedTotal: number;
  projectedOverrunCents: number;
  projectedOverrun: number;
  projectedPercentage: number;
  estimatedDaysToExhaust: number | null;
  riskLevel: PredictiveRiskLevel;
}

export interface BudgetAnomaly {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  currency: Currency;
  spentAmount: number;
  baselineAmount: number;
  increasePercent: number;
  reason: string;
}

export interface BudgetRecommendation {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  currency: Currency;
  currentBudget: number;
  historicalAvg: number;
  recommendedBudget: number;
  deltaAmount: number;
  reason: string;
}

/**
 * Analiza el ritmo de gasto (burn rate) de un presupuesto semanal o mensual
 * y proyecta si excederá el límite antes de finalizar el período.
 */
export function analyzeBudgetBurnRate(
  budget: Budget,
  referenceDate: Date = new Date(),
): BudgetBurnRateAnalysis {
  const period = budget.period === "weekly" ? "weekly" : "monthly";
  const amountCents =
    budget.amountCents ?? toCents(budget.amount || 0);
  const spentCents =
    budget.spentAmountCents ?? toCents(budget.spentAmount || 0);

  let daysElapsed: number;
  let totalDaysInPeriod: number;

  if (period === "weekly") {
    // Lunes = 1 .. Domingo = 7
    const jsDay = referenceDate.getDay();
    daysElapsed = jsDay === 0 ? 7 : jsDay;
    totalDaysInPeriod = 7;
  } else {
    daysElapsed = Math.max(1, referenceDate.getDate());
    totalDaysInPeriod = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth() + 1,
      0,
    ).getDate();
  }

  const daysRemaining = Math.max(0, totalDaysInPeriod - daysElapsed);
  const dailyBurnRateCents =
    daysElapsed > 0 ? Math.round(spentCents / daysElapsed) : 0;
  const projectedTotalCents =
    spentCents + dailyBurnRateCents * daysRemaining;
  const projectedOverrunCents = Math.max(0, projectedTotalCents - amountCents);
  const projectedPercentage =
    amountCents > 0 ? Math.round((projectedTotalCents / amountCents) * 100) : 0;

  let estimatedDaysToExhaust: number | null = null;
  if (spentCents >= amountCents) {
    estimatedDaysToExhaust = 0;
  } else if (dailyBurnRateCents > 0) {
    estimatedDaysToExhaust = Math.ceil(
      (amountCents - spentCents) / dailyBurnRateCents,
    );
  }

  let riskLevel: PredictiveRiskLevel = "safe";
  if (spentCents >= amountCents || projectedPercentage >= 110) {
    riskLevel = "danger";
  } else if (projectedPercentage >= 95 || (amountCents > 0 && spentCents / amountCents >= 0.8)) {
    riskLevel = "warning";
  }

  return {
    budgetId: budget.id,
    categoryName: budget.categoryName || "Categoría",
    period,
    daysElapsed,
    totalDaysInPeriod,
    daysRemaining,
    dailyBurnRateCents,
    projectedTotalCents,
    projectedTotal: fromCents(projectedTotalCents),
    projectedOverrunCents,
    projectedOverrun: fromCents(projectedOverrunCents),
    projectedPercentage,
    estimatedDaysToExhaust,
    riskLevel,
  };
}

/**
 * Detecta categorías con aumentos inusuales comparando contra el mes/semana anterior
 * y contra el promedio histórico de los últimos 3 meses.
 */
export function detectBudgetAnomalies(budgets: Budget[]): BudgetAnomaly[] {
  const anomalies: BudgetAnomaly[] = [];

  for (const b of budgets) {
    const currency = b.currency || "ARS";
    const minMeaningfulCents = currency === "ARS" ? 500_000 : 2_000; // $5.000 ARS o $20 USD/EUR
    const spentCents = b.spentAmountCents ?? toCents(b.spentAmount || 0);
    if (spentCents < minMeaningfulCents) continue;

    const prevCents =
      b.previousSpentAmountCents ?? toCents(b.previousSpentAmount || 0);
    const histAvgCents =
      b.historicalAvgCents ?? toCents(b.historicalAvgAmount || 0);

    // Priorizar comparación contra promedio histórico de 3 meses si existe; si no, contra período anterior
    const baselineCents = histAvgCents > 0 ? histAvgCents : prevCents;
    if (baselineCents <= 0) continue;

    const increasePct = Math.round(
      ((spentCents - baselineCents) / baselineCents) * 100,
    );

    if (increasePct >= 25) {
      anomalies.push({
        budgetId: b.id,
        categoryId: b.categoryId,
        categoryName: b.categoryName || "Categoría",
        currency,
        spentAmount: fromCents(spentCents),
        baselineAmount: fromCents(baselineCents),
        increasePercent: increasePct,
        reason:
          histAvgCents > 0
            ? `+${increasePct}% sobre tu promedio de los últimos 3 meses`
            : `+${increasePct}% respecto al período anterior`,
      });
    }
  }

  return anomalies.sort((a, b) => b.increasePercent - a.increasePercent);
}

/**
 * Genera recomendaciones de ajuste de presupuesto basadas en el promedio histórico real
 * (+5% de margen de seguridad, redondeado a múltiplos limpios según la moneda).
 */
export function generateBudgetRecommendations(
  budgets: Budget[],
): BudgetRecommendation[] {
  const recs: BudgetRecommendation[] = [];

  for (const b of budgets) {
    const histAvgCents =
      b.historicalAvgCents ?? toCents(b.historicalAvgAmount || 0);
    const currentCents = b.amountCents ?? toCents(b.amount || 0);
    if (histAvgCents <= 0 || currentCents <= 0) continue;

    const rawSuggestedCents = Math.round(histAvgCents * 1.05);
    const stepCents = b.currency === "ARS" ? 100_000 : 500; // $1.000 ARS o $5 USD/EUR
    const suggestedCents = Math.max(
      stepCents,
      Math.round(rawSuggestedCents / stepCents) * stepCents,
    );

    const diffRatio = Math.abs(suggestedCents - currentCents) / currentCents;
    if (diffRatio < 0.15) continue; // Solo sugerir si la diferencia es >= 15%

    const deltaCents = suggestedCents - currentCents;
    recs.push({
      budgetId: b.id,
      categoryId: b.categoryId,
      categoryName: b.categoryName || "Categoría",
      currency: b.currency || "ARS",
      currentBudget: fromCents(currentCents),
      historicalAvg: fromCents(histAvgCents),
      recommendedBudget: fromCents(suggestedCents),
      deltaAmount: fromCents(deltaCents),
      reason:
        deltaCents > 0
          ? "Tu presupuesto actual está por debajo de tu gasto histórico promedio"
          : "Puedes ajustar a la baja y liberar margen de ahorro según tu historial",
    });
  }

  return recs;
}
