import {
  computeCurrencyMetrics,
  convertCentsBetweenCurrencies,
} from "../financial-metrics";
import type { Account, RecurringExpense, SavingsGoal } from "@/types";

const baseDate = new Date(2026, 11, 15, 12, 0, 0); // 2026-12-15

const makeAccount = (overrides: Partial<Account>): Account => ({
  id: "acc-1",
  name: "Cuenta",
  type: "checking",
  currency: "ARS",
  balance: 0,
  balanceCents: 0,
  color: "#000",
  icon: "wallet",
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  ...overrides,
});

const makeGoal = (overrides: Partial<SavingsGoal>): SavingsGoal => ({
  id: "goal-1",
  name: "Meta",
  targetAmount: 100000,
  targetAmountCents: 10000000,
  currentAmount: 0,
  currentAmountCents: 0,
  currency: "ARS",
  icon: "piggy-bank",
  color: "#17b26a",
  status: "active",
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  ...overrides,
});

const makeRec = (overrides: Partial<RecurringExpense>): RecurringExpense => ({
  id: "rec-1",
  type: "expense",
  name: "Internet",
  amount: 20000,
  amountCents: 2000000,
  currency: "ARS",
  accountId: "acc-1",
  categoryId: "cat-services",
  dueDate: "2026-12-20",
  dueDay: 20,
  frequency: "monthly",
  isVariable: false,
  icon: "wifi",
  color: "#e23d28",
  isActive: true,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  ...overrides,
});

describe("financial-metrics: canonical Net Worth & 3-way distribution", () => {
  it("computes realCash, reserved (all goal statuses), committed, available and netWorth in exact cents", () => {
    const accounts: Account[] = [
      makeAccount({ id: "a1", balance: 100000, balanceCents: 10000000 }),
      makeAccount({ id: "a2", balance: -5000, balanceCents: -500000 }), // overdraft
      makeAccount({
        id: "cc1",
        type: "credit",
        balance: -30000,
        balanceCents: -3000000,
        futureInstallmentsDebt: 45000,
        futureInstallmentsDebtCents: 4500000,
      }),
      // USD account should be ignored for ARS
      makeAccount({
        id: "usd1",
        currency: "USD",
        balance: 500,
        balanceCents: 50000,
      }),
    ];

    const goals: SavingsGoal[] = [
      makeGoal({ id: "g1", currentAmount: 25000, currentAmountCents: 2500000, status: "active" }),
      makeGoal({ id: "g2", currentAmount: 10000, currentAmountCents: 1000000, status: "paused" }),
    ];

    const recurring: RecurringExpense[] = [
      makeRec({ id: "r1", amount: 20000, amountCents: 2000000, dueDate: "2026-12-20" }),
      // Already paid this month -> should not count as pending
      makeRec({
        id: "r2",
        amount: 15000,
        amountCents: 1500000,
        dueDate: "2026-12-05",
        lastPaidDate: "2026-12-05",
      }),
    ];

    const m = computeCurrencyMetrics("ARS", accounts, goals, recurring, baseDate);

    expect(m.realCash).toBe(100000);
    expect(m.negativeAccountsDebt).toBe(5000);
    expect(m.creditCardBilledDebt).toBe(30000);
    expect(m.futureInstallmentsDebt).toBe(45000);
    expect(m.immediateDebt).toBe(35000);
    expect(m.totalDebtWithInstallments).toBe(80000);
    expect(m.reservedGoals).toBe(35000); // active + paused both preserved
    expect(m.pendingRecurringExpenses).toBe(20000);
    expect(m.committed).toBe(50000); // 20k recurring + 30k credit billed
    expect(m.available).toBe(50000); // 100k cash - 50k committed
    expect(m.realBalance).toBe(95000); // 100k - 5k overdraft
    expect(m.netWorth).toBe(100000); // 95k realBalance + 35k goals - 30k credit
    expect(m.netWorthAfterInstallments).toBe(55000); // 100k - 45k future installments
  });

  it("clamps available to 0 when committed exceeds cash", () => {
    const accounts = [
      makeAccount({ balance: 10000, balanceCents: 1000000 }),
      makeAccount({ id: "cc", type: "credit", balance: -40000, balanceCents: -4000000 }),
    ];
    const m = computeCurrencyMetrics("ARS", accounts, [], [], baseDate);
    expect(m.available).toBe(0);
    expect(m.netWorth).toBe(-30000);
  });

  it("converts cents accurately between currencies", () => {
    const rates = { ARS: 1, USD: 1200, EUR: 1300 };
    // 100 USD (10000 cents) -> 120,000 ARS (12000000 cents)
    expect(convertCentsBetweenCurrencies(10000, "USD", "ARS", rates)).toBe(12000000);
    // 120,000 ARS -> 100 USD
    expect(convertCentsBetweenCurrencies(12000000, "ARS", "USD", rates)).toBe(10000);
  });
});
