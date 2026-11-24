/**
 * Mock API handlers — interceptan las rutas REST y devuelven
 * datos desde la base de datos en memoria (mock/db.ts).
 *
 * Activo cuando EXPO_PUBLIC_USE_MOCK=true
 */

import type {
  Account,
  AnnualReport,
  ApiResponse,
  Budget,
  Category,
  CreateInstallmentPayload,
  CreditCardInstallment,
  CreditCardStatement,
  Currency,
  GoalContributionPayload,
  GoalWithdrawPayload,
  MonthlyReport,
  PaginatedResponse,
  PayStatementPayload,
  RecurringExpense,
  RecurringProcessResult,
  SavingsGoal,
  SetBudgetPayload,
  ShareInviteResponse,
  ShareJoinResponse,
  SharedResourceType,
  SystemStats,
  Transaction,
  UserSettings,
  UserSettingsPatch,
} from "@/types";
import { colors } from "../../../tailwind.config";
import {
  delay,
  generateId,
  mockAccounts,
  mockBudgets,
  mockCategories,
  mockGoals,
  mockInstallments,
  mockRecurringExpenses,
  mockStatements,
  mockTransactions,
} from "./db";

// Clones mutables para simular escritura
let accounts: Account[] = [...mockAccounts];
let transactions: Transaction[] = [...mockTransactions];
let goals: SavingsGoal[] = [...mockGoals];
let recurringExpenses: RecurringExpense[] = [...mockRecurringExpenses];

// ─── Util ─────────────────────────────────────────────────────────────────────

function ok<T>(data: T): ApiResponse<T> {
  return { data, success: true };
}

function paginate<T>(
  items: T[],
  page = 1,
  pageSize = 20,
): PaginatedResponse<T> {
  const start = (page - 1) * pageSize;
  const data = items.slice(start, start + pageSize);
  return {
    data,
    total: items.length,
    page,
    pageSize,
    hasNextPage: start + pageSize < items.length,
  };
}

// ─── Accounts ─────────────────────────────────────────────────────────────────

export const mockAccountHandlers = {
  async list(): Promise<PaginatedResponse<Account>> {
    await delay();
    return paginate(accounts);
  },

  async get(id: string): Promise<ApiResponse<Account>> {
    await delay(80);
    const found = accounts.find((a) => a.id === id);
    if (!found) throw new Error(`Cuenta ${id} no encontrada`);
    return ok(found);
  },

  async create(
    data: Omit<Account, "id" | "createdAt" | "updatedAt">,
  ): Promise<ApiResponse<Account>> {
    await delay();
    const now = new Date().toISOString();
    const account: Account = {
      ...data,
      balanceCents: data.balanceCents ?? Math.round(data.balance * 100),
      creditLimitCents:
        data.creditLimit != null
          ? data.creditLimitCents ?? Math.round(data.creditLimit * 100)
          : undefined,
      id: generateId(),
      createdAt: now,
      updatedAt: now,
    };
    accounts.push(account);
    return ok(account);
  },

  async update(
    id: string,
    data: Partial<Omit<Account, "id" | "createdAt" | "updatedAt">>,
  ): Promise<ApiResponse<Account>> {
    await delay();
    const idx = accounts.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error(`Cuenta ${id} no encontrada`);
    accounts[idx] = {
      ...accounts[idx],
      ...data,
      balanceCents:
        data.balance !== undefined
          ? Math.round(data.balance * 100)
          : accounts[idx].balanceCents,
      updatedAt: new Date().toISOString(),
    };
    return ok(accounts[idx]);
  },

  async delete(id: string): Promise<ApiResponse<null>> {
    await delay();
    accounts = accounts.filter((a) => a.id !== id);
    return ok(null);
  },
};

// ─── Categories ───────────────────────────────────────────────────────────────

export const mockCategoryHandlers = {
  async list(type?: string): Promise<PaginatedResponse<Category>> {
    await delay(60);
    const filtered = type
      ? mockCategories.filter((c) => c.type === type)
      : [...mockCategories];
    return paginate(filtered, 1, Math.max(filtered.length, 20));
  },

  async create(
    payload: import("@/types").CreateCategoryPayload,
  ): Promise<ApiResponse<Category>> {
    await delay(80);
    const newCat: Category = {
      id: `cat-u-${Date.now()}`,
      userId: "mock-user",
      name: payload.name,
      icon: payload.icon,
      color: payload.color,
      type: payload.type,
      isDefault: false,
    };
    mockCategories.unshift(newCat);
    return ok(newCat);
  },

  async update(
    id: string,
    payload: Partial<import("@/types").CreateCategoryPayload>,
  ): Promise<ApiResponse<Category>> {
    await delay(80);
    const idx = mockCategories.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Categoría no encontrada");
    mockCategories[idx] = { ...mockCategories[idx], ...payload };
    return ok(mockCategories[idx]);
  },

  async remove(id: string): Promise<ApiResponse<null>> {
    await delay(80);
    const idx = mockCategories.findIndex((c) => c.id === id && !c.isDefault);
    if (idx !== -1) {
      mockCategories.splice(idx, 1);
    }
    return ok(null);
  },
};

// ─── Transactions ──────────────────────────────────────────────────────────────

interface TxFilters {
  accountId?: string;
  categoryId?: string;
  goalId?: string;
  type?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export const mockTransactionHandlers = {
  async list(filters: TxFilters = {}): Promise<PaginatedResponse<Transaction>> {
    await delay();
    let result = [...transactions];

    if (filters.accountId) {
      result = result.filter(
        (t) =>
          t.accountId === filters.accountId ||
          t.toAccountId === filters.accountId,
      );
    }
    if (filters.categoryId)
      result = result.filter((t) => t.categoryId === filters.categoryId);
    if (filters.goalId)
      result = result.filter((t) => t.goalId === filters.goalId);
    if (filters.type) result = result.filter((t) => t.type === filters.type);
    if (filters.startDate)
      result = result.filter((t) => t.date >= filters.startDate!);
    if (filters.endDate)
      result = result.filter((t) => t.date <= filters.endDate!);

    // Más recientes primero
    result.sort((a, b) => b.date.localeCompare(a.date));

    return paginate(result, filters.page, filters.pageSize);
  },

  async get(id: string): Promise<ApiResponse<Transaction>> {
    await delay(80);
    const found = transactions.find((t) => t.id === id);
    if (!found) throw new Error(`Transacción ${id} no encontrada`);
    return ok(found);
  },

  async create(
    data: Omit<Transaction, "id" | "createdAt" | "updatedAt">,
  ): Promise<ApiResponse<Transaction>> {
    await delay();
    const now = new Date().toISOString();
    const tx: Transaction = {
      ...data,
      amountCents: data.amountCents ?? Math.round(data.amount * 100),
      id: generateId(),
      createdAt: now,
      updatedAt: now,
    };
    transactions.push(tx);

    // Actualiza balance de la cuenta origen
    const accIdx = accounts.findIndex((a) => a.id === data.accountId);
    if (accIdx !== -1) {
      const delta =
        data.type === "income"
          ? data.amount
          : data.type === "expense"
            ? -data.amount
            : data.type === "transfer"
              ? -data.amount
              : 0;
      accounts[accIdx].balance += delta;
      accounts[accIdx].updatedAt = now;
    }

    // Actualiza balance de la cuenta destino si es transferencia
    if (data.type === "transfer" && data.toAccountId) {
      const toAccIdx = accounts.findIndex((a) => a.id === data.toAccountId);
      if (toAccIdx !== -1) {
        accounts[toAccIdx].balance += data.amount;
        accounts[toAccIdx].updatedAt = now;
      }
    }

    // Actualiza meta de ahorro si corresponde (ej. ingreso directo a meta)
    if (data.goalId) {
      const goal = goals.find((g) => g.id === data.goalId);
      if (goal) {
        if (
          data.type === "expense" ||
          data.type === "transfer" ||
          (data.type === "income" && data.categoryId !== "cat-savings")
        ) {
          goal.currentAmount += data.amount;
        } else if (
          data.type === "income" &&
          data.categoryId === "cat-savings"
        ) {
          goal.currentAmount = Math.max(0, goal.currentAmount - data.amount);
        }
        if (goal.currentAmount >= goal.targetAmount) {
          goal.status = "completed";
        } else if (goal.status === "completed") {
          goal.status = "active";
        }
        goal.updatedAt = now;
      }
    }

    return ok(tx);
  },

  async update(
    id: string,
    data: Partial<Omit<Transaction, "id" | "createdAt" | "updatedAt">>,
  ): Promise<ApiResponse<Transaction>> {
    await delay();
    const idx = transactions.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error(`Transacción ${id} no encontrada`);

    const oldTx = transactions[idx];

    // Revertir efecto previo en cuenta origen
    const oldAccIdx = accounts.findIndex((a) => a.id === oldTx.accountId);
    if (oldAccIdx !== -1) {
      const oldDelta =
        oldTx.type === "income"
          ? -oldTx.amount
          : oldTx.type === "expense"
            ? oldTx.amount
            : oldTx.type === "transfer"
              ? oldTx.amount
              : 0;
      accounts[oldAccIdx].balance += oldDelta;
    }

    // Revertir efecto previo en cuenta destino si era transferencia
    if (oldTx.type === "transfer" && oldTx.toAccountId) {
      const oldToAccIdx = accounts.findIndex((a) => a.id === oldTx.toAccountId);
      if (oldToAccIdx !== -1) {
        accounts[oldToAccIdx].balance -= oldTx.amount;
      }
    }

    // Revertir efecto previo en meta de ahorro si existía
    if (oldTx.goalId) {
      const goal = goals.find((g) => g.id === oldTx.goalId);
      if (goal) {
        if (
          oldTx.type === "expense" ||
          oldTx.type === "transfer" ||
          (oldTx.type === "income" && oldTx.categoryId !== "cat-savings")
        ) {
          goal.currentAmount = Math.max(0, goal.currentAmount - oldTx.amount);
        } else if (
          oldTx.type === "income" &&
          oldTx.categoryId === "cat-savings"
        ) {
          goal.currentAmount = Math.max(0, goal.currentAmount + oldTx.amount);
        }
      }
    }

    // Crear versión actualizada
    const now = new Date().toISOString();
    const updatedTx: Transaction = {
      ...oldTx,
      ...data,
      updatedAt: now,
    };
    transactions[idx] = updatedTx;

    // Aplicar nuevo efecto en cuenta origen
    const newAccIdx = accounts.findIndex((a) => a.id === updatedTx.accountId);
    if (newAccIdx !== -1) {
      const newDelta =
        updatedTx.type === "income"
          ? updatedTx.amount
          : updatedTx.type === "expense"
            ? -updatedTx.amount
            : updatedTx.type === "transfer"
              ? -updatedTx.amount
              : 0;
      accounts[newAccIdx].balance += newDelta;
      accounts[newAccIdx].updatedAt = now;
    }

    // Aplicar nuevo efecto en cuenta destino
    if (updatedTx.type === "transfer" && updatedTx.toAccountId) {
      const newToAccIdx = accounts.findIndex(
        (a) => a.id === updatedTx.toAccountId,
      );
      if (newToAccIdx !== -1) {
        accounts[newToAccIdx].balance += updatedTx.amount;
        accounts[newToAccIdx].updatedAt = now;
      }
    }

    // Aplicar nuevo efecto en meta de ahorro
    if (updatedTx.goalId) {
      const goal = goals.find((g) => g.id === updatedTx.goalId);
      if (goal) {
        if (
          updatedTx.type === "expense" ||
          updatedTx.type === "transfer" ||
          (updatedTx.type === "income" &&
            updatedTx.categoryId !== "cat-savings")
        ) {
          goal.currentAmount = Math.max(
            0,
            goal.currentAmount + updatedTx.amount,
          );
        } else if (
          updatedTx.type === "income" &&
          updatedTx.categoryId === "cat-savings"
        ) {
          goal.currentAmount = Math.max(
            0,
            goal.currentAmount - updatedTx.amount,
          );
        }
        if (goal.currentAmount >= goal.targetAmount) {
          goal.status = "completed";
        } else if (goal.status === "completed") {
          goal.status = "active";
        }
        goal.updatedAt = now;
      }
    }

    return ok(updatedTx);
  },

  async delete(id: string): Promise<ApiResponse<null>> {
    await delay();
    const tx = transactions.find((t) => t.id === id);
    if (tx) {
      // Revierte el efecto en el balance origen
      const accIdx = accounts.findIndex((a) => a.id === tx.accountId);
      if (accIdx !== -1) {
        const delta =
          tx.type === "income"
            ? -tx.amount
            : tx.type === "expense"
              ? tx.amount
              : tx.type === "transfer"
                ? tx.amount
                : 0;
        accounts[accIdx].balance += delta;
      }

      // Revierte el efecto en la cuenta destino si era transferencia
      if (tx.type === "transfer" && tx.toAccountId) {
        const toAccIdx = accounts.findIndex((a) => a.id === tx.toAccountId);
        if (toAccIdx !== -1) {
          accounts[toAccIdx].balance -= tx.amount;
        }
      }

      // Revierte el efecto en la meta de ahorro
      if (tx.goalId) {
        const goal = goals.find((g) => g.id === tx.goalId);
        if (goal) {
          if (
            tx.type === "expense" ||
            tx.type === "transfer" ||
            (tx.type === "income" && tx.categoryId !== "cat-savings")
          ) {
            goal.currentAmount = Math.max(0, goal.currentAmount - tx.amount);
          } else if (
            tx.type === "income" &&
            tx.categoryId === "cat-savings"
          ) {
            goal.currentAmount = Math.max(0, goal.currentAmount + tx.amount);
          }
          if (goal.currentAmount >= goal.targetAmount) {
            goal.status = "completed";
          } else if (goal.status === "completed") {
            goal.status = "active";
          }
          goal.updatedAt = new Date().toISOString();
        }
      }

      transactions = transactions.filter((t) => t.id !== id);
    }
    return ok(null);
  },
};

// ─── Goals ────────────────────────────────────────────────────────────────────

export const mockGoalHandlers = {
  async list(): Promise<PaginatedResponse<SavingsGoal>> {
    await delay();
    return paginate(goals);
  },

  async get(id: string): Promise<ApiResponse<SavingsGoal>> {
    await delay(80);
    const found = goals.find((g) => g.id === id);
    if (!found) throw new Error(`Meta ${id} no encontrada`);
    return ok(found);
  },

  async create(
    data: Omit<SavingsGoal, "id" | "createdAt" | "updatedAt">,
  ): Promise<ApiResponse<SavingsGoal>> {
    await delay();
    const now = new Date().toISOString();
    const goal: SavingsGoal = {
      ...data,
      targetAmountCents:
        data.targetAmountCents ?? Math.round(data.targetAmount * 100),
      currentAmountCents:
        data.currentAmountCents ?? Math.round(data.currentAmount * 100),
      id: generateId(),
      createdAt: now,
      updatedAt: now,
    };
    goals.push(goal);
    return ok(goal);
  },

  async update(
    id: string,
    data: Partial<Omit<SavingsGoal, "id" | "createdAt" | "updatedAt">>,
  ): Promise<ApiResponse<SavingsGoal>> {
    await delay();
    const idx = goals.findIndex((g) => g.id === id);
    if (idx === -1) throw new Error(`Meta ${id} no encontrada`);
    goals[idx] = {
      ...goals[idx],
      ...data,
      updatedAt: new Date().toISOString(),
    };
    // Auto-completar si alcanzó el objetivo
    if (goals[idx].currentAmount >= goals[idx].targetAmount) {
      goals[idx].status = "completed";
    }
    return ok(goals[idx]);
  },

  async delete(id: string): Promise<ApiResponse<null>> {
    await delay();
    goals = goals.filter((g) => g.id !== id);
    return ok(null);
  },

  async contribute(
    id: string,
    payload: GoalContributionPayload,
  ): Promise<ApiResponse<{ goal: SavingsGoal; transaction: Transaction }>> {
    await delay();
    const gIdx = goals.findIndex((g) => g.id === id);
    if (gIdx === -1) throw new Error(`Meta ${id} no encontrada`);

    const isDirectIncome = Boolean(payload.isDirectIncome || !payload.accountId);
    const now = new Date().toISOString();
    const goal = goals[gIdx];

    if (!isDirectIncome && payload.accountId) {
      const accIdx = accounts.findIndex((a) => a.id === payload.accountId);
      if (accIdx === -1) throw new Error(`Cuenta no encontrada`);
      // Descontar saldo de la cuenta
      accounts[accIdx].balance -= payload.amount;
      accounts[accIdx].updatedAt = now;
    }

    // Aumentar monto ahorrado en la meta
    goal.currentAmount += payload.amount;
    goal.updatedAt = now;
    if (goal.currentAmount >= goal.targetAmount) {
      goal.status = "completed";
    }

    // Registrar transacción de ahorro o ingreso directo
    const tx: Transaction = {
      id: generateId(),
      accountId: isDirectIncome ? "direct-goal" : (payload.accountId as string),
      categoryId: isDirectIncome
        ? (payload.categoryId || "cat-contribution")
        : "cat-savings",
      goalId: id,
      type: isDirectIncome ? "income" : "expense",
      amount: payload.amount,
      currency: goal.currency,
      description: isDirectIncome
        ? `Ingreso directo a meta: ${goal.name}`
        : `Aporte a meta: ${goal.name}`,
      note: payload.note,
      date: payload.date ?? now,
      createdAt: now,
      updatedAt: now,
    };
    transactions.push(tx);

    return ok({ goal, transaction: tx });
  },

  async withdraw(
    id: string,
    payload: GoalWithdrawPayload,
  ): Promise<ApiResponse<{ goal: SavingsGoal; transaction: Transaction }>> {
    await delay();
    const gIdx = goals.findIndex((g) => g.id === id);
    if (gIdx === -1) throw new Error(`Meta ${id} no encontrada`);

    const accIdx = accounts.findIndex((a) => a.id === payload.accountId);
    if (accIdx === -1) throw new Error(`Cuenta no encontrada`);

    const now = new Date().toISOString();
    const goal = goals[gIdx];

    // Reintegrar saldo a la cuenta
    accounts[accIdx].balance += payload.amount;
    accounts[accIdx].updatedAt = now;

    // Reducir monto ahorrado
    goal.currentAmount = Math.max(0, goal.currentAmount - payload.amount);
    goal.updatedAt = now;
    if (goal.currentAmount < goal.targetAmount && goal.status === "completed") {
      goal.status = "active";
    }

    // Registrar transacción de reintegro
    const tx: Transaction = {
      id: generateId(),
      accountId: payload.accountId,
      categoryId: "cat-savings",
      goalId: id,
      type: "income",
      amount: payload.amount,
      currency: goal.currency,
      description: `Retiro de meta: ${goal.name}`,
      note: payload.note,
      date: payload.date ?? now,
      createdAt: now,
      updatedAt: now,
    };
    transactions.push(tx);

    return ok({ goal, transaction: tx });
  },
};

// ─── Reports ──────────────────────────────────────────────────────────────────

export const mockReportHandlers = {
  async monthly(
    year: number,
    month: number,
  ): Promise<ApiResponse<MonthlyReport>> {
    await delay(150);

    // Filtra transacciones del mes (excluyendo transferencias internas a metas, pero incluyendo ingresos directos a metas)
    const prefix = `${year}-${String(month).padStart(2, "0")}`;
    const monthTx = transactions.filter(
      (t) =>
        t.date.startsWith(prefix) &&
        t.categoryId !== "cat-savings" &&
        (!t.goalId || t.type === "income"),
    );

    const totalIncome = monthTx
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amount, 0);
    const totalExpenses = monthTx
      .filter((t) => t.type === "expense")
      .reduce((s, t) => s + t.amount, 0);

    // Agrupa gastos por categoría
    const expMap = new Map<string, number>();
    monthTx
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        expMap.set(t.categoryId, (expMap.get(t.categoryId) ?? 0) + t.amount);
      });

    const byExpenseCategory = Array.from(expMap.entries())
      .map(([catId, total]) => {
        const cat = mockCategories.find((c) => c.id === catId) as Category;
        return {
          categoryId: catId,
          categoryName: cat?.name ?? catId,
          categoryIcon: cat?.icon ?? "tag",
          categoryColor: cat?.color ?? colors.accent.slate,
          total,
          transactionCount: monthTx.filter((t) => t.categoryId === catId)
            .length,
          percentage: totalExpenses > 0 ? (total / totalExpenses) * 100 : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    // Agrupa ingresos por categoría
    const incMap = new Map<string, number>();
    monthTx
      .filter((t) => t.type === "income")
      .forEach((t) => {
        incMap.set(t.categoryId, (incMap.get(t.categoryId) ?? 0) + t.amount);
      });

    const byIncomeCategory = Array.from(incMap.entries())
      .map(([catId, total]) => {
        const cat = mockCategories.find((c) => c.id === catId) as Category;
        return {
          categoryId: catId,
          categoryName: cat?.name ?? catId,
          categoryIcon: cat?.icon ?? "tag",
          categoryColor: cat?.color ?? colors.accent.slate,
          total,
          transactionCount: monthTx.filter((t) => t.categoryId === catId)
            .length,
          percentage: totalIncome > 0 ? (total / totalIncome) * 100 : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    return ok({
      month,
      year,
      totalIncome,
      totalExpenses,
      netBalance: totalIncome - totalExpenses,
      byCategory: byExpenseCategory,
      byExpenseCategory,
      byIncomeCategory,
    });
  },

  async annual(year: number): Promise<ApiResponse<AnnualReport>> {
    await delay(180);

    const yearPrefix = String(year);
    const yearTx = transactions.filter(
      (t) =>
        t.date.startsWith(yearPrefix) &&
        t.categoryId !== "cat-savings" &&
        (!t.goalId || t.type === "income"),
    );

    const totalIncome = yearTx
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amount, 0);
    const totalExpenses = yearTx
      .filter((t) => t.type === "expense")
      .reduce((s, t) => s + t.amount, 0);
    const netBalance = totalIncome - totalExpenses;

    // Agrupa gastos anuales por categoría
    const expMap = new Map<string, number>();
    yearTx
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        expMap.set(t.categoryId, (expMap.get(t.categoryId) ?? 0) + t.amount);
      });

    const byExpenseCategory = Array.from(expMap.entries())
      .map(([catId, total]) => {
        const cat = mockCategories.find((c) => c.id === catId) as Category;
        return {
          categoryId: catId,
          categoryName: cat?.name ?? catId,
          categoryIcon: cat?.icon ?? "tag",
          categoryColor: cat?.color ?? colors.accent.slate,
          total,
          transactionCount: yearTx.filter((t) => t.categoryId === catId).length,
          percentage: totalExpenses > 0 ? (total / totalExpenses) * 100 : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    // Agrupa ingresos anuales por categoría
    const incMap = new Map<string, number>();
    yearTx
      .filter((t) => t.type === "income")
      .forEach((t) => {
        incMap.set(t.categoryId, (incMap.get(t.categoryId) ?? 0) + t.amount);
      });

    const byIncomeCategory = Array.from(incMap.entries())
      .map(([catId, total]) => {
        const cat = mockCategories.find((c) => c.id === catId) as Category;
        return {
          categoryId: catId,
          categoryName: cat?.name ?? catId,
          categoryIcon: cat?.icon ?? "tag",
          categoryColor: cat?.color ?? colors.accent.slate,
          total,
          transactionCount: yearTx.filter((t) => t.categoryId === catId).length,
          percentage: totalIncome > 0 ? (total / totalIncome) * 100 : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    // Desglose mes a mes
    const MONTH_NAMES = [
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
    const monthlyBreakdown = MONTH_NAMES.map((name, idx) => {
      const m = idx + 1;
      const mPrefix = `${year}-${String(m).padStart(2, "0")}`;
      const mTx = yearTx.filter((t) => t.date.startsWith(mPrefix));
      const inc = mTx
        .filter((t) => t.type === "income")
        .reduce((s, t) => s + t.amount, 0);
      const exp = mTx
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + t.amount, 0);
      return {
        month: m,
        monthName: name,
        income: inc,
        expense: exp,
        net: inc - exp,
      };
    });

    return ok({
      year,
      totalIncome,
      totalExpenses,
      netBalance,
      byExpenseCategory,
      byIncomeCategory,
      monthlyBreakdown,
    });
  },

  async stats(): Promise<ApiResponse<SystemStats>> {
    await delay(80);
    const totalRecords = accounts.length + transactions.length + goals.length;
    return ok({
      activeUsers: 1,
      totalAccounts: accounts.length,
      totalTransactions: transactions.length,
      totalGoals: goals.length,
      dbSizeBytes: 32768 + totalRecords * 512,
      dbQuotaBytes: 5 * 1024 * 1024 * 1024,
    });
  },
};

// ─── Gastos Automáticos / Recurrentes ─────────────────────────────────────────

export const mockRecurringExpenseHandlers = {
  async list(): Promise<PaginatedResponse<RecurringExpense>> {
    await delay();
    const enriched = recurringExpenses.map((r) => {
      const acc = accounts.find((a) => a.id === r.accountId);
      return {
        ...r,
        accountName: acc?.name ?? r.accountName,
        accountColor: acc?.color ?? r.accountColor,
      };
    });
    return paginate(enriched);
  },

  async create(
    payload: Omit<RecurringExpense, "id" | "createdAt" | "updatedAt">,
  ): Promise<ApiResponse<RecurringExpense>> {
    await delay();
    const acc = accounts.find((a) => a.id === payload.accountId);
    const now = new Date().toISOString();
    const newItem: RecurringExpense = {
      ...payload,
      amountCents: payload.amountCents ?? Math.round(payload.amount * 100),
      id: `rec-${generateId()}`,
      accountName: acc?.name,
      accountColor: acc?.color,
      createdAt: now,
      updatedAt: now,
    };
    recurringExpenses.push(newItem);
    return ok(newItem);
  },

  async update(
    id: string,
    payload: Partial<Omit<RecurringExpense, "id" | "createdAt" | "updatedAt">>,
  ): Promise<ApiResponse<RecurringExpense>> {
    await delay();
    const idx = recurringExpenses.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error("Gasto automático no encontrado");
    const nextAccId = payload.accountId ?? recurringExpenses[idx].accountId;
    const acc = accounts.find((a) => a.id === nextAccId);
    recurringExpenses[idx] = {
      ...recurringExpenses[idx],
      ...payload,
      accountName: acc?.name ?? recurringExpenses[idx].accountName,
      accountColor: acc?.color ?? recurringExpenses[idx].accountColor,
      updatedAt: new Date().toISOString(),
    };
    return ok(recurringExpenses[idx]);
  },

  async remove(id: string): Promise<ApiResponse<null>> {
    await delay();
    recurringExpenses = recurringExpenses.filter((r) => r.id !== id);
    return ok(null);
  },

  async pay(
    id: string,
    payload?: { amount?: number; updateBaseAmount?: boolean; note?: string },
  ): Promise<ApiResponse<RecurringExpense>> {
    await delay();
    const idx = recurringExpenses.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error("Registro automático no encontrado");
    const item = recurringExpenses[idx];
    const today = new Date().toISOString().slice(0, 10);
    const effectiveAmount = payload?.amount ?? item.amount;
    const isIncome = item.type === "income";

    // Acreditar o descontar en la cuenta asociada
    const accIdx = accounts.findIndex((a) => a.id === item.accountId);
    if (accIdx !== -1) {
      accounts[accIdx] = {
        ...accounts[accIdx],
        balance: isIncome
          ? accounts[accIdx].balance + effectiveAmount
          : accounts[accIdx].balance - effectiveAmount,
        updatedAt: new Date().toISOString(),
      };
    }

    // Registrar transacción
    transactions.unshift({
      id: `tx-${generateId()}`,
      accountId: item.accountId,
      categoryId:
        item.categoryId || (isIncome ? "cat-salary" : "cat-services"),
      type: isIncome ? "income" : "expense",
      amount: effectiveAmount,
      currency: item.currency,
      description: `${isIncome ? "Ingreso automático" : "Gasto automático"}: ${item.name}`,
      note:
        payload?.note ??
        (isIncome
          ? "Acreditación de ingreso automático"
          : "Pago de gasto automático"),
      date: today,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const nextDue = new Date(`${item.dueDate || today}T12:00:00Z`);
    if (item.frequency === "weekly") {
      nextDue.setUTCDate(nextDue.getUTCDate() + 7);
    } else if (item.frequency === "yearly") {
      nextDue.setUTCFullYear(nextDue.getUTCFullYear() + 1);
    } else {
      nextDue.setUTCMonth(nextDue.getUTCMonth() + 1);
    }

    recurringExpenses[idx] = {
      ...item,
      amount:
        payload?.updateBaseAmount && payload?.amount
          ? payload.amount
          : item.amount,
      lastPaidDate: today,
      dueDate: nextDue.toISOString().slice(0, 10),
      updatedAt: new Date().toISOString(),
    };

    return ok(recurringExpenses[idx]);
  },

  async skip(id: string): Promise<ApiResponse<RecurringExpense>> {
    await delay(80);
    const idx = recurringExpenses.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error("Registro automático no encontrado");
    const item = recurringExpenses[idx];
    const today = new Date().toISOString().slice(0, 10);
    const nextDue = new Date(`${item.dueDate || today}T12:00:00Z`);
    if (item.frequency === "weekly") {
      nextDue.setUTCDate(nextDue.getUTCDate() + 7);
    } else if (item.frequency === "yearly") {
      nextDue.setUTCFullYear(nextDue.getUTCFullYear() + 1);
    } else {
      nextDue.setUTCMonth(nextDue.getUTCMonth() + 1);
    }
    recurringExpenses[idx] = {
      ...item,
      dueDate: nextDue.toISOString().slice(0, 10),
      updatedAt: new Date().toISOString(),
    };
    return ok(recurringExpenses[idx]);
  },

  async getSettings(): Promise<ApiResponse<UserSettings>> {
    await delay(50);
    return ok(mockUserSettings);
  },

  async updateSettings(
    patch: UserSettingsPatch,
  ): Promise<ApiResponse<UserSettings>> {
    await delay(80);
    mockUserSettings = {
      ...mockUserSettings,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return ok(mockUserSettings);
  },

  async processDue(payload?: {
    localDate?: string;
    localTime?: string;
  }): Promise<ApiResponse<RecurringProcessResult>> {
    await delay(80);
    const localDate = payload?.localDate ?? new Date().toISOString().slice(0, 10);
    const localTime = payload?.localTime ?? "09:00";
    const appliedFixed: RecurringExpense[] = [];
    const dueVariable: RecurringExpense[] = [];

    for (const item of [...recurringExpenses]) {
      if (!item.isActive || item.dueDate > localDate) continue;
      if (!item.isVariable) {
        const res = await this.pay(item.id);
        appliedFixed.push(res.data);
      } else {
        const isPastDay = item.dueDate < localDate;
        const isTodayAtOrAfterHour =
          item.dueDate === localDate && localTime >= mockUserSettings.reminderTime;
        if (isPastDay || isTodayAtOrAfterHour) {
          dueVariable.push(item);
        }
      }
    }

    return ok({
      appliedFixed,
      dueVariable,
      settings: mockUserSettings,
    });
  },
};

let mockUserSettings: UserSettings = {
  userId: "mock-user",
  reminderTime: "09:00",
  theme: "light",
  accentTheme: "crimson",
  updatedAt: new Date().toISOString(),
};

export const mockShareHandlers = {
  async createInvite(
    resourceType: SharedResourceType,
    resourceId: string,
    role: "editor" | "viewer" = "editor",
  ): Promise<ApiResponse<ShareInviteResponse>> {
    await delay(100);
    const code = `UNPO-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    return ok({
      code,
      resourceType,
      resourceId,
      role,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });
  },

  async join(code: string): Promise<ApiResponse<ShareJoinResponse>> {
    await delay(150);
    const firstAcc = accounts[0];
    if (firstAcc) {
      firstAcc.isShared = true;
      firstAcc.isOwner = true;
      firstAcc.members = [
        { userId: "mock-owner", displayName: "Tú", role: "owner" },
        { userId: "mock-guest", displayName: `Invitado (${code})`, role: "editor" },
      ];
    }
    return ok({
      resourceType: "account",
      resourceId: firstAcc?.id ?? "acc-1",
      resourceName: firstAcc?.name ?? "Cuenta Compartida",
      role: "editor",
    });
  },

  async leave(
    resourceType: SharedResourceType,
    resourceId: string,
    targetUserId?: string,
  ): Promise<ApiResponse<null>> {
    await delay(100);
    if (resourceType === "account") {
      const acc = accounts.find((a) => a.id === resourceId);
      if (acc) {
        acc.members = (acc.members || []).filter(
          (m) => m.userId !== (targetUserId || "mock-guest"),
        );
        acc.isShared = (acc.members?.length || 0) > 1;
      }
    } else {
      const goal = goals.find((g) => g.id === resourceId);
      if (goal) {
        goal.members = (goal.members || []).filter(
          (m) => m.userId !== (targetUserId || "mock-guest"),
        );
        goal.isShared = (goal.members?.length || 0) > 1;
      }
    }
    return ok(null);
  },

  async getAuditLogs(
    resourceType: SharedResourceType,
    resourceId: string,
  ): Promise<ApiResponse<any[]>> {
    await delay(80);
    return ok([
      {
        id: "aud-1",
        resourceType,
        resourceId,
        userId: "mock-owner",
        userName: "Tú",
        action: "invite_created",
        details: "Código generado (Rol: Editor)",
        createdAt: new Date().toISOString(),
      },
    ]);
  },
};

// ─── Tarjetas de Crédito: Cuotas & Resúmenes Mock Handlers ───────────────────
let installments: CreditCardInstallment[] = [...mockInstallments];
let statements: CreditCardStatement[] = [...mockStatements];

export const mockInstallmentHandlers = {
  async list(accountId?: string): Promise<ApiResponse<CreditCardInstallment[]>> {
    await delay();
    let res = installments;
    if (accountId) res = res.filter((i) => i.accountId === accountId);
    return ok(res);
  },

  async create(
    payload: CreateInstallmentPayload,
  ): Promise<ApiResponse<CreditCardInstallment>> {
    await delay();
    const totalCents = Math.round(payload.totalAmount * 100);
    const cashCents = Math.round((payload.cashPrice ?? payload.totalAmount) * 100);
    const instCents = Math.round(totalCents / payload.installmentsCount);
    const id = `inst-${generateId()}`;
    const now = new Date().toISOString();

    const newInst: CreditCardInstallment = {
      id,
      accountId: payload.accountId,
      description: payload.description,
      totalAmount: totalCents / 100,
      totalAmountCents: totalCents,
      cashPrice: cashCents / 100,
      cashPriceCents: cashCents,
      installmentsCount: payload.installmentsCount,
      installmentAmount: instCents / 100,
      installmentAmountCents: instCents,
      paidInstallmentsCount: 1,
      remainingAmountCents: totalCents - instCents,
      firstDueDate: payload.firstDueDate || now.slice(0, 10),
      status: "active",
      createdAt: now,
    };

    installments.unshift(newInst);

    // Agregar transacción de cuota 1
    const tx: Transaction = {
      id: generateId(),
      accountId: payload.accountId,
      categoryId: payload.categoryId || "cat-other-exp",
      type: "expense",
      amount: instCents / 100,
      amountCents: instCents,
      currency: "ARS",
      description: `${payload.description} (Cuota 1/${payload.installmentsCount})`,
      date: payload.firstDueDate || now.slice(0, 10),
      installmentId: id,
      installmentNumber: 1,
      installmentsTotal: payload.installmentsCount,
      createdAt: now,
      updatedAt: now,
    };
    transactions.unshift(tx);

    const acc = accounts.find((a) => a.id === payload.accountId);
    if (acc) {
      acc.balance -= instCents / 100;
      acc.balanceCents = (acc.balanceCents ?? Math.round(acc.balance * 100)) - instCents;
    }

    return ok(newInst);
  },

  async cancel(id: string): Promise<ApiResponse<{ success: boolean }>> {
    await delay();
    const idx = installments.findIndex((i) => i.id === id);
    if (idx !== -1) {
      installments[idx].status = "cancelled";
    }
    return ok({ success: true });
  },
};

export const mockStatementHandlers = {
  async list(accountId?: string): Promise<ApiResponse<CreditCardStatement[]>> {
    await delay();
    let res = statements;
    if (accountId) res = res.filter((s) => s.accountId === accountId);
    return ok(res);
  },

  async generate(
    accountId: string,
    closingDate?: string,
    dueDate?: string,
  ): Promise<ApiResponse<CreditCardStatement>> {
    await delay();
    const acc = accounts.find((a) => a.id === accountId);
    const close = closingDate || new Date().toISOString().slice(0, 10);
    const due = dueDate || new Date().toISOString().slice(0, 10);
    const charges = Math.abs(acc?.balance ?? 0);
    const chargesCents = Math.round(charges * 100);

    const newStmt: CreditCardStatement = {
      id: `stmt-${generateId()}`,
      accountId,
      periodStart: close,
      closingDate: close,
      dueDate: due,
      previousBalance: 0,
      previousBalanceCents: 0,
      charges,
      chargesCents,
      installments: 0,
      installmentsCents: 0,
      interest: 0,
      interestCents: 0,
      totalDue: charges,
      totalDueCents: chargesCents,
      minimumDue: Math.round(charges * 0.1),
      minimumDueCents: Math.round(chargesCents * 0.1),
      paidAmount: 0,
      paidAmountCents: 0,
      status: "closed",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    statements.unshift(newStmt);
    return ok(newStmt);
  },

  async pay(
    statementId: string,
    payload: PayStatementPayload,
  ): Promise<ApiResponse<CreditCardStatement>> {
    await delay();
    const idx = statements.findIndex((s) => s.id === statementId);
    if (idx === -1) throw new Error("Resumen no encontrado");

    const stmt = statements[idx];
    const payCents = Math.round(payload.amount * 100);
    stmt.paidAmountCents += payCents;
    stmt.paidAmount = stmt.paidAmountCents / 100;
    stmt.status = stmt.paidAmountCents >= stmt.totalDueCents ? "paid_full" : "paid_partial";
    stmt.updatedAt = new Date().toISOString();

    // Descontar de cuenta origen y acreditar a tarjeta
    const fromAcc = accounts.find((a) => a.id === payload.fromAccountId);
    const toAcc = accounts.find((a) => a.id === stmt.accountId);
    if (fromAcc) {
      fromAcc.balance -= payload.amount;
      fromAcc.balanceCents = (fromAcc.balanceCents ?? 0) - payCents;
    }
    if (toAcc) {
      toAcc.balance += payload.amount;
      toAcc.balanceCents = (toAcc.balanceCents ?? 0) + payCents;
    }

    return ok(stmt);
  },
};

// ─── Presupuestos Mensuales Mock Handlers ──────────────────────────────────────
let budgets: Budget[] = [...mockBudgets];

export const mockBudgetHandlers = {
  async list(
    currency: Currency = "ARS",
    month?: number,
    year?: number,
  ): Promise<ApiResponse<Budget[]>> {
    await delay();
    const now = new Date();
    const curYear = year ?? now.getFullYear();
    const curMonth = month ?? now.getMonth() + 1;
    const mPrefix = `${curYear}-${String(curMonth).padStart(2, "0")}`;

    const res = budgets
      .filter((b) => b.currency === currency)
      .map((b) => {
        const cat = mockCategories.find((c) => c.id === b.categoryId);
        const spent = transactions
          .filter(
            (t) =>
              t.type === "expense" &&
              t.categoryId === b.categoryId &&
              t.date.startsWith(mPrefix),
          )
          .reduce((sum, t) => sum + t.amount, 0);
        const spentCents = Math.round(spent * 100);
        const pct = b.amount > 0 ? Math.round((spent / b.amount) * 100) : 0;

        return {
          ...b,
          categoryName: cat?.name ?? b.categoryName,
          categoryIcon: cat?.icon ?? b.categoryIcon,
          categoryColor: cat?.color ?? b.categoryColor,
          spentAmount: spent,
          spentAmountCents: spentCents,
          percentage: pct,
        };
      });

    return ok(res);
  },

  async set(payload: SetBudgetPayload): Promise<ApiResponse<Budget>> {
    await delay();
    const cat = mockCategories.find((c) => c.id === payload.categoryId);
    const curr = payload.currency || "ARS";
    const amountCents = Math.round(payload.amount * 100);
    const idx = budgets.findIndex(
      (b) => b.categoryId === payload.categoryId && b.currency === curr,
    );

    const now = new Date().toISOString();
    if (idx !== -1) {
      budgets[idx] = {
        ...budgets[idx],
        amount: payload.amount,
        amountCents,
        updatedAt: now,
      };
      return ok(budgets[idx]);
    } else {
      const newBudget: Budget = {
        id: `bdg-${generateId()}`,
        categoryId: payload.categoryId,
        categoryName: cat?.name,
        categoryIcon: cat?.icon,
        categoryColor: cat?.color,
        currency: curr,
        amount: payload.amount,
        amountCents,
        spentAmount: 0,
        spentAmountCents: 0,
        percentage: 0,
        createdAt: now,
        updatedAt: now,
      };
      budgets.push(newBudget);
      return ok(newBudget);
    }
  },

  async delete(id: string): Promise<ApiResponse<null>> {
    await delay();
    budgets = budgets.filter((b) => b.id !== id);
    return ok(null);
  },
};
