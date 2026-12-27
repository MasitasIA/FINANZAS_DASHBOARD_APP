import {
  buildCalendarProjection,
  type CalendarCashflowEvent,
} from "../calendar-projection";

describe("calendar-projection: running balance, negative risk & liquidity", () => {
  it("projects running balance, flags negative risk days, and avoids double counting card installments", () => {
    const events: CalendarCashflowEvent[] = [
      { id: "e1", date: "2026-12-18", title: "Alquiler", amount: 80000, type: "expense" },
      { id: "e2", date: "2026-12-20", title: "Vto Visa", amount: 40000, type: "card_due", accountId: "cc1" },
      // Installment on same card cc1 must NOT be double counted!
      { id: "e3", date: "2026-12-20", title: "Cuota TV", amount: 15000, type: "installment", accountId: "cc1" },
      { id: "e4", date: "2026-12-25", title: "Sueldo", amount: 200000, type: "income" },
    ];

    // Starting liquid balance = 100,000 ARS (10,000,000 cents) on 2026-12-15
    const proj = buildCalendarProjection(10_000_000, events, "2026-12-15");

    expect(proj.startingBalance).toBe(100000);
    // Day 18: 100k - 80k = 20k
    expect(proj.balanceByEventId["e1"].projectedBalance).toBe(20000);
    expect(proj.balanceByEventId["e1"].isNegativeRisk).toBe(false);
    // Day 20: 20k - 40k = -20k (installment e3 ignored due to card_due)
    expect(proj.balanceByEventId["e2"].projectedBalance).toBe(-20000);
    expect(proj.balanceByEventId["e2"].isNegativeRisk).toBe(true);
    expect(proj.balanceByEventId["e3"]).toBeUndefined();
    // Day 25: -20k + 200k = +180k
    expect(proj.balanceByEventId["e4"].projectedBalance).toBe(180000);

    expect(proj.hasNegativeRisk).toBe(true);
    expect(proj.negativeRiskDates).toEqual(["2026-12-20"]);
    expect(proj.maxShortfall).toBe(20000);
    expect(proj.endingBalance).toBe(180000);

    // Liquidity until next income (2026-12-25 -> 10 days away)
    expect(proj.nextIncomeDate).toBe("2026-12-25");
    expect(proj.daysUntilNextIncome).toBe(10);
    expect(proj.expensesBeforeNextIncome).toBe(120000);
    expect(proj.liquidityBeforeNextIncome).toBe(-20000);
    expect(proj.safeDailyAllowance).toBe(0);
  });

  it("computes positive safe daily allowance until next income", () => {
    const events: CalendarCashflowEvent[] = [
      { id: "e1", date: "2026-12-18", title: "Luz", amount: 20000, type: "expense" },
      { id: "e2", date: "2026-12-25", title: "Sueldo", amount: 150000, type: "income" },
    ];
    const proj = buildCalendarProjection(12_000_000, events, "2026-12-15");

    expect(proj.hasNegativeRisk).toBe(false);
    expect(proj.liquidityBeforeNextIncome).toBe(100000); // 120k - 20k
    expect(proj.daysUntilNextIncome).toBe(10);
    expect(proj.safeDailyAllowance).toBe(10000); // 100k / 10 days
  });
});
