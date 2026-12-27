import {
  simulateInstallmentPurchase,
  projectCreditCardMonths,
  simulateStatementPayment,
} from "../credit-analytics";
import type { CreditCardInstallment } from "@/types";

describe("credit-analytics: purchase simulator, projections & statement pay", () => {
  it("simulates 0% interest purchase with exact cent splitting and limit impact", () => {
    const res = simulateInstallmentPurchase({
      cashPrice: 100,
      totalFinanced: 100,
      installmentsCount: 3,
      monthlyInflationPct: 3,
      currentAvailableLimit: 250,
    });

    expect(res.scheduleCents).toEqual([3334, 3333, 3333]);
    expect(res.surchargeCents).toBe(0);
    expect(res.implicitMonthlyRatePct).toBe(0);
    expect(res.financingBeatsCash).toBe(true); // 0% interest beats 3% monthly inflation
    expect(res.remainingLimitAfterPurchase).toBe(150);
    expect(res.exceedsLimit).toBe(false);
  });

  it("detects high financing cost and limit overflow", () => {
    const res = simulateInstallmentPurchase({
      cashPrice: 100000,
      totalFinanced: 160000,
      installmentsCount: 6,
      monthlyInflationPct: 2,
      currentAvailableLimit: 120000,
    });

    expect(res.surcharge).toBe(60000);
    expect(res.surchargePercent).toBe(60);
    expect(res.implicitMonthlyRatePct).toBeGreaterThan(10);
    expect(res.implicitTeaPct).toBeGreaterThan(200);
    expect(res.financingBeatsCash).toBe(false);
    expect(res.exceedsLimit).toBe(true);
    expect(res.remainingLimitAfterPurchase).toBe(-40000);
  });

  it("projects month-by-month debt reduction and credit limit release", () => {
    const installments: CreditCardInstallment[] = [
      {
        id: "i1",
        accountId: "cc1",
        description: "Notebook",
        totalAmount: 60000,
        totalAmountCents: 6000000,
        cashPrice: 60000,
        cashPriceCents: 6000000,
        installmentsCount: 3,
        installmentAmount: 20000,
        installmentAmountCents: 2000000,
        paidInstallmentsCount: 1, // 2 remaining
        firstDueDate: "2026-11-10",
        status: "active",
        createdAt: "2026-11-01",
      },
    ];

    const proj = projectCreditCardMonths(
      { creditLimit: 100000, creditLimitCents: 10000000, balance: -10000, balanceCents: -1000000 },
      installments,
      4,
      new Date(2026, 11, 10),
    );

    expect(proj).toHaveLength(4);
    expect(proj[0].installmentsDue).toBe(20000);
    expect(proj[1].installmentsDue).toBe(20000);
    expect(proj[2].installmentsDue).toBe(0);
    expect(proj[2].projectedAvailableLimit).toBe(100000); // full limit released
  });

  it("simulates partial vs full statement payment accurately", () => {
    const full = simulateStatementPayment(50000, 5000, 50000, 10);
    expect(full.isFullPayment).toBe(true);
    expect(full.remainingBalance).toBe(0);
    expect(full.estimatedNextMonthInterest).toBe(0);

    const partial = simulateStatementPayment(50000, 5000, 10000, 10);
    expect(partial.isFullPayment).toBe(false);
    expect(partial.isBelowMinimum).toBe(false);
    expect(partial.remainingBalance).toBe(40000);
    expect(partial.estimatedNextMonthInterest).toBe(4000);
    expect(partial.estimatedNextMonthTotal).toBe(44000);
  });
});
