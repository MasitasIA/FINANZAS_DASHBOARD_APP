import {
  analyzeBudgetBurnRate,
  detectBudgetAnomalies,
  generateBudgetRecommendations,
} from "../smart-budgets";
import type { Budget } from "@/types";

const makeBudget = (overrides: Partial<Budget>): Budget => ({
  id: "b1",
  categoryId: "cat-food",
  categoryName: "Comida",
  currency: "ARS",
  period: "monthly",
  amount: 100000,
  amountCents: 10000000,
  spentAmount: 0,
  spentAmountCents: 0,
  previousSpentAmount: 0,
  previousSpentAmountCents: 0,
  historicalAvgAmount: 0,
  historicalAvgCents: 0,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  ...overrides,
});

describe("smart-budgets: burn rate, anomalies & historical recommendations", () => {
  it("projects monthly overrun accurately when burn rate is too high", () => {
    // Day 10 of 31-day December, already spent 60,000 of 100,000 -> 6,000/day -> projected 186,000
    const b = makeBudget({ spentAmount: 60000, spentAmountCents: 6000000 });
    const analysis = analyzeBudgetBurnRate(b, new Date(2026, 11, 10));

    expect(analysis.daysElapsed).toBe(10);
    expect(analysis.totalDaysInPeriod).toBe(31);
    expect(analysis.projectedTotal).toBe(186000);
    expect(analysis.projectedOverrun).toBe(86000);
    expect(analysis.riskLevel).toBe("danger");
    expect(analysis.estimatedDaysToExhaust).toBe(7); // 40k / 6k = 6.66 -> 7
  });

  it("handles weekly budget burn rate properly", () => {
    // Wednesday (day 3 of 7), spent 15,000 of 50,000 -> 5,000/day -> projected 35,000 (safe)
    const b = makeBudget({
      period: "weekly",
      amount: 50000,
      amountCents: 5000000,
      spentAmount: 15000,
      spentAmountCents: 1500000,
    });
    const wednesday = new Date(2026, 11, 16); // Dec 16, 2026 is Wednesday
    const analysis = analyzeBudgetBurnRate(b, wednesday);

    expect(analysis.period).toBe("weekly");
    expect(analysis.daysElapsed).toBe(3);
    expect(analysis.totalDaysInPeriod).toBe(7);
    expect(analysis.projectedTotal).toBe(35000);
    expect(analysis.riskLevel).toBe("safe");
  });

  it("detects unusual spending spikes >= 25% above 3-month baseline", () => {
    const budgets = [
      makeBudget({
        id: "b-spike",
        categoryName: "Ocio",
        spentAmount: 80000,
        spentAmountCents: 8000000,
        historicalAvgAmount: 50000,
        historicalAvgCents: 5000000,
      }),
      makeBudget({
        id: "b-normal",
        categoryName: "Comida",
        spentAmount: 55000,
        spentAmountCents: 5500000,
        historicalAvgAmount: 50000,
        historicalAvgCents: 5000000,
      }),
    ];

    const anomalies = detectBudgetAnomalies(budgets);
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0].categoryName).toBe("Ocio");
    expect(anomalies[0].increasePercent).toBe(60);
  });

  it("generates historical budget recommendations when difference >= 15%", () => {
    const budgets = [
      makeBudget({
        id: "b-under",
        amount: 50000,
        amountCents: 5000000,
        historicalAvgAmount: 80000,
        historicalAvgCents: 8000000,
      }),
    ];

    const recs = generateBudgetRecommendations(budgets);
    expect(recs).toHaveLength(1);
    // 80,000 * 1.05 = 84,000
    expect(recs[0].recommendedBudget).toBe(84000);
    expect(recs[0].deltaAmount).toBe(34000);
  });
});
