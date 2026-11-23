import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Currency } from "@/types";

export type SimulatedExpenseTag = "fixed" | "variable" | "savings";

export interface SimulatedItem {
  id: string;
  name: string;
  amount: number;
  enabled: boolean;
  tag?: SimulatedExpenseTag;
  color: string;
}

const EXPENSE_PALETTE = [
  "#e23d28",
  "#3b82f6",
  "#f59e0b",
  "#8b5cf6",
  "#10b981",
  "#ec4899",
  "#06aed4",
  "#f97066",
];

const DEFAULT_INCOMES: SimulatedItem[] = [
  {
    id: "sim-inc-1",
    name: "Ingreso principal / Sueldo",
    amount: 1200000,
    enabled: true,
    color: "#17b26a",
  },
];

const DEFAULT_EXPENSES: SimulatedItem[] = [
  {
    id: "sim-exp-1",
    name: "Alquiler / Vivienda",
    amount: 350000,
    enabled: true,
    tag: "fixed",
    color: "#e23d28",
  },
  {
    id: "sim-exp-2",
    name: "Supermercado y Comida",
    amount: 220000,
    enabled: true,
    tag: "variable",
    color: "#3b82f6",
  },
  {
    id: "sim-exp-3",
    name: "Servicios e Internet",
    amount: 65000,
    enabled: true,
    tag: "fixed",
    color: "#f59e0b",
  },
];

interface SimulatorState {
  currency: Currency;
  incomes: SimulatedItem[];
  expenses: SimulatedItem[];
  hydrated: boolean;

  setCurrency: (currency: Currency) => void;
  addIncome: (name: string, amount: number) => void;
  updateIncome: (
    id: string,
    patch: Partial<Pick<SimulatedItem, "name" | "amount" | "enabled">>,
  ) => void;
  toggleIncome: (id: string) => void;
  removeIncome: (id: string) => void;

  addExpense: (
    name: string,
    amount: number,
    tag?: SimulatedExpenseTag,
  ) => void;
  updateExpense: (
    id: string,
    patch: Partial<
      Pick<SimulatedItem, "name" | "amount" | "enabled" | "tag" | "color">
    >,
  ) => void;
  toggleExpense: (id: string) => void;
  removeExpense: (id: string) => void;

  importItems: (
    newIncomes: { name: string; amount: number }[],
    newExpenses: { name: string; amount: number; tag?: SimulatedExpenseTag }[],
  ) => void;
  resetSimulator: () => void;
}

export const useSimulatorStore = create<SimulatorState>()(
  persist(
    (set) => ({
      currency: "ARS",
      incomes: DEFAULT_INCOMES,
      expenses: DEFAULT_EXPENSES,
      hydrated: false,

      setCurrency: (currency) => set({ currency }),

      addIncome: (name, amount) =>
        set((state) => ({
          incomes: [
            ...state.incomes,
            {
              id: `sim-inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: name.trim() || "Nuevo ingreso",
              amount: Math.max(0, amount),
              enabled: true,
              color: "#17b26a",
            },
          ],
        })),

      updateIncome: (id, patch) =>
        set((state) => ({
          incomes: state.incomes.map((item) =>
            item.id === id ? { ...item, ...patch } : item,
          ),
        })),

      toggleIncome: (id) =>
        set((state) => ({
          incomes: state.incomes.map((item) =>
            item.id === id ? { ...item, enabled: !item.enabled } : item,
          ),
        })),

      removeIncome: (id) =>
        set((state) => ({
          incomes: state.incomes.filter((item) => item.id !== id),
        })),

      addExpense: (name, amount, tag = "variable") =>
        set((state) => {
          const color =
            EXPENSE_PALETTE[state.expenses.length % EXPENSE_PALETTE.length];
          return {
            expenses: [
              ...state.expenses,
              {
                id: `sim-exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                name: name.trim() || "Nuevo gasto",
                amount: Math.max(0, amount),
                enabled: true,
                tag,
                color,
              },
            ],
          };
        }),

      updateExpense: (id, patch) =>
        set((state) => ({
          expenses: state.expenses.map((item) =>
            item.id === id ? { ...item, ...patch } : item,
          ),
        })),

      toggleExpense: (id) =>
        set((state) => ({
          expenses: state.expenses.map((item) =>
            item.id === id ? { ...item, enabled: !item.enabled } : item,
          ),
        })),

      removeExpense: (id) =>
        set((state) => ({
          expenses: state.expenses.filter((item) => item.id !== id),
        })),

      importItems: (newIncomes, newExpenses) =>
        set((state) => {
          const mappedInc: SimulatedItem[] = newIncomes.map((inc, i) => ({
            id: `sim-inc-imp-${Date.now()}-${i}`,
            name: inc.name,
            amount: inc.amount,
            enabled: true,
            color: "#17b26a",
          }));
          const mappedExp: SimulatedItem[] = newExpenses.map((exp, i) => ({
            id: `sim-exp-imp-${Date.now()}-${i}`,
            name: exp.name,
            amount: exp.amount,
            enabled: true,
            tag: exp.tag ?? "fixed",
            color:
              EXPENSE_PALETTE[
                (state.expenses.length + i) % EXPENSE_PALETTE.length
              ],
          }));
          return {
            incomes: mappedInc.length > 0 ? mappedInc : state.incomes,
            expenses:
              mappedExp.length > 0
                ? [...state.expenses, ...mappedExp]
                : state.expenses,
          };
        }),

      resetSimulator: () =>
        set({
          incomes: DEFAULT_INCOMES,
          expenses: DEFAULT_EXPENSES,
        }),
    }),
    {
      name: "unpo-budget-simulator-v1",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        currency: state.currency,
        incomes: state.incomes,
        expenses: state.expenses,
      }),
      onRehydrateStorage: () => () => {
        useSimulatorStore.setState({ hydrated: true });
      },
    },
  ),
);
