import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Currency, SimulatorCloudData } from "@/types";
import {
  FALLBACK_EXCHANGE_RATES,
  type DollarType,
  type ExchangeRates,
} from "@/utils/exchange";

export type SimulatedExpenseTag = "fixed" | "variable" | "savings";

export interface SimulatedItem {
  id: string;
  /** Identificador estable de origen real (ej: "rec:<id>" o "inst:<id>") para evitar duplicados */
  sourceId?: string;
  name: string;
  /** Monto guardado en su moneda base (`currency`, por defecto "ARS") */
  amount: number;
  /** Moneda original en la que fue cargado/importado el ítem para convertir sin pérdida de precisión */
  currency?: Currency;
  enabled: boolean;
  tag?: SimulatedExpenseTag;
  color: string;
}

export interface ImportRealItemInput {
  sourceId: string;
  name: string;
  amount: number;
  currency: Currency;
  tag?: SimulatedExpenseTag;
}

export interface ImportItemsResult {
  addedCount: number;
  updatedCount: number;
  unchangedCount: number;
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
    currency: "ARS",
    enabled: true,
    color: "#17b26a",
  },
];

const DEFAULT_EXPENSES: SimulatedItem[] = [
  {
    id: "sim-exp-1",
    name: "Alquiler / Vivienda",
    amount: 350000,
    currency: "ARS",
    enabled: true,
    tag: "fixed",
    color: "#e23d28",
  },
  {
    id: "sim-exp-2",
    name: "Supermercado y Comida",
    amount: 220000,
    currency: "ARS",
    enabled: true,
    tag: "variable",
    color: "#3b82f6",
  },
  {
    id: "sim-exp-3",
    name: "Servicios e Internet",
    amount: 65000,
    currency: "ARS",
    enabled: true,
    tag: "fixed",
    color: "#f59e0b",
  },
];

interface SimulatorState {
  currency: Currency;
  dollarType: DollarType;
  customUsdRate: number | null;
  customEurRate: number | null;
  lastApiRates: ExchangeRates;
  incomes: SimulatedItem[];
  expenses: SimulatedItem[];
  hydrated: boolean;
  /** Contador que incrementa solo ante cambios hechos por el usuario local para disparar el guardado en la nube */
  localRevision: number;
  cloudSyncStatus: "idle" | "syncing" | "synced" | "error";

  setCurrency: (currency: Currency) => void;
  setDollarType: (dollarType: DollarType) => void;
  setCustomUsdRate: (rate: number | null) => void;
  setCustomEurRate: (rate: number | null) => void;
  setLastApiRates: (rates: ExchangeRates) => void;
  setCloudSyncStatus: (status: "idle" | "syncing" | "synced" | "error") => void;
  hydrateFromCloud: (cloudData: SimulatorCloudData) => void;

  addIncome: (name: string, amount: number, currency?: Currency) => void;
  updateIncome: (
    id: string,
    patch: Partial<
      Pick<SimulatedItem, "name" | "amount" | "currency" | "enabled">
    >,
  ) => void;
  toggleIncome: (id: string) => void;
  removeIncome: (id: string) => void;

  addExpense: (
    name: string,
    amount: number,
    tag?: SimulatedExpenseTag,
    currency?: Currency,
  ) => void;
  updateExpense: (
    id: string,
    patch: Partial<
      Pick<
        SimulatedItem,
        "name" | "amount" | "currency" | "enabled" | "tag" | "color"
      >
    >,
  ) => void;
  toggleExpense: (id: string) => void;
  removeExpense: (id: string) => void;

  importItems: (
    newIncomes: ImportRealItemInput[],
    newExpenses: ImportRealItemInput[],
  ) => ImportItemsResult;
  resetSimulator: () => void;
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

function mergeRealList(
  existing: SimulatedItem[],
  incoming: ImportRealItemInput[],
  kind: "income" | "expense",
): { items: SimulatedItem[]; added: number; updated: number; unchanged: number } {
  const next = [...existing];
  let added = 0;
  let updated = 0;
  let unchanged = 0;

  for (let i = 0; i < incoming.length; i++) {
    const inc = incoming[i];
    const cleanName = inc.name.trim();
    const cleanAmount = Math.max(0, Math.round(inc.amount * 100) / 100);
    const cleanCurrency = inc.currency || "ARS";

    // Buscar primero por sourceId exacto; luego fallback para ítems importados previos sin sourceId
    let matchIdx = next.findIndex(
      (item) => item.sourceId && item.sourceId === inc.sourceId,
    );
    if (matchIdx === -1) {
      matchIdx = next.findIndex(
        (item) =>
          !item.sourceId &&
          item.id.startsWith(kind === "income" ? "sim-inc-imp-" : "sim-exp-imp-") &&
          normalizeName(item.name) === normalizeName(cleanName),
      );
    }

    if (matchIdx !== -1) {
      const current = next[matchIdx];
      const currentCurrency = current.currency ?? "ARS";
      const hasChanged =
        current.amount !== cleanAmount ||
        currentCurrency !== cleanCurrency ||
        current.name !== cleanName ||
        current.sourceId !== inc.sourceId;

      if (hasChanged) {
        next[matchIdx] = {
          ...current,
          sourceId: inc.sourceId,
          name: cleanName,
          amount: cleanAmount,
          currency: cleanCurrency,
        };
        updated++;
      } else {
        unchanged++;
      }
    } else {
      const color =
        kind === "income"
          ? "#17b26a"
          : EXPENSE_PALETTE[next.length % EXPENSE_PALETTE.length];
      next.push({
        id: `sim-${kind === "income" ? "inc" : "exp"}-imp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        sourceId: inc.sourceId,
        name: cleanName,
        amount: cleanAmount,
        currency: cleanCurrency,
        enabled: true,
        tag: kind === "expense" ? (inc.tag ?? "fixed") : undefined,
        color,
      });
      added++;
    }
  }

  return { items: next, added, updated, unchanged };
}

export const useSimulatorStore = create<SimulatorState>()(
  persist(
    (set) => ({
      currency: "ARS",
      dollarType: "oficial",
      customUsdRate: null,
      customEurRate: null,
      lastApiRates: FALLBACK_EXCHANGE_RATES,
      incomes: DEFAULT_INCOMES,
      expenses: DEFAULT_EXPENSES,
      hydrated: false,
      localRevision: 0,
      cloudSyncStatus: "idle",

      setCurrency: (currency) =>
        set((s) => ({ currency, localRevision: s.localRevision + 1 })),
      setDollarType: (dollarType) =>
        set((s) => ({
          dollarType,
          customUsdRate: null,
          localRevision: s.localRevision + 1,
        })),
      setCustomUsdRate: (customUsdRate) =>
        set((s) => ({ customUsdRate, localRevision: s.localRevision + 1 })),
      setCustomEurRate: (customEurRate) =>
        set((s) => ({ customEurRate, localRevision: s.localRevision + 1 })),
      setLastApiRates: (lastApiRates) => set({ lastApiRates }),
      setCloudSyncStatus: (cloudSyncStatus) => set({ cloudSyncStatus }),
      hydrateFromCloud: (cloudData) =>
        set({
          currency: cloudData.currency || "ARS",
          dollarType: cloudData.dollarType || "oficial",
          customUsdRate: cloudData.customUsdRate ?? null,
          customEurRate: cloudData.customEurRate ?? null,
          incomes: Array.isArray(cloudData.incomes)
            ? cloudData.incomes
            : DEFAULT_INCOMES,
          expenses: Array.isArray(cloudData.expenses)
            ? cloudData.expenses
            : DEFAULT_EXPENSES,
          cloudSyncStatus: "synced",
        }),

      addIncome: (name, amount, currency) =>
        set((state) => ({
          localRevision: state.localRevision + 1,
          incomes: [
            ...state.incomes,
            {
              id: `sim-inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: name.trim() || "Nuevo ingreso",
              amount: Math.max(0, amount),
              currency: currency ?? state.currency,
              enabled: true,
              color: "#17b26a",
            },
          ],
        })),

      updateIncome: (id, patch) =>
        set((state) => ({
          localRevision: state.localRevision + 1,
          incomes: state.incomes.map((item) =>
            item.id === id ? { ...item, ...patch } : item,
          ),
        })),

      toggleIncome: (id) =>
        set((state) => ({
          localRevision: state.localRevision + 1,
          incomes: state.incomes.map((item) =>
            item.id === id ? { ...item, enabled: !item.enabled } : item,
          ),
        })),

      removeIncome: (id) =>
        set((state) => ({
          localRevision: state.localRevision + 1,
          incomes: state.incomes.filter((item) => item.id !== id),
        })),

      addExpense: (name, amount, tag = "variable", currency) =>
        set((state) => {
          const color =
            EXPENSE_PALETTE[state.expenses.length % EXPENSE_PALETTE.length];
          return {
            localRevision: state.localRevision + 1,
            expenses: [
              ...state.expenses,
              {
                id: `sim-exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                name: name.trim() || "Nuevo gasto",
                amount: Math.max(0, amount),
                currency: currency ?? state.currency,
                enabled: true,
                tag,
                color,
              },
            ],
          };
        }),

      updateExpense: (id, patch) =>
        set((state) => ({
          localRevision: state.localRevision + 1,
          expenses: state.expenses.map((item) =>
            item.id === id ? { ...item, ...patch } : item,
          ),
        })),

      toggleExpense: (id) =>
        set((state) => ({
          localRevision: state.localRevision + 1,
          expenses: state.expenses.map((item) =>
            item.id === id ? { ...item, enabled: !item.enabled } : item,
          ),
        })),

      removeExpense: (id) =>
        set((state) => ({
          localRevision: state.localRevision + 1,
          expenses: state.expenses.filter((item) => item.id !== id),
        })),

      importItems: (newIncomes, newExpenses) => {
        let result: ImportItemsResult = {
          addedCount: 0,
          updatedCount: 0,
          unchangedCount: 0,
        };

        set((state) => {
          const mergedInc = mergeRealList(state.incomes, newIncomes, "income");
          const mergedExp = mergeRealList(
            state.expenses,
            newExpenses,
            "expense",
          );
          result = {
            addedCount: mergedInc.added + mergedExp.added,
            updatedCount: mergedInc.updated + mergedExp.updated,
            unchangedCount: mergedInc.unchanged + mergedExp.unchanged,
          };
          const changed = result.addedCount > 0 || result.updatedCount > 0;
          return {
            localRevision: changed
              ? state.localRevision + 1
              : state.localRevision,
            incomes: mergedInc.items,
            expenses: mergedExp.items,
          };
        });

        return result;
      },

      resetSimulator: () =>
        set((state) => ({
          localRevision: state.localRevision + 1,
          incomes: DEFAULT_INCOMES,
          expenses: DEFAULT_EXPENSES,
          customUsdRate: null,
          customEurRate: null,
        })),
    }),
    {
      name: "unpo-budget-simulator-v1",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        currency: state.currency,
        dollarType: state.dollarType,
        customUsdRate: state.customUsdRate,
        customEurRate: state.customEurRate,
        lastApiRates: state.lastApiRates,
        incomes: state.incomes,
        expenses: state.expenses,
      }),
      onRehydrateStorage: () => () => {
        useSimulatorStore.setState({ hydrated: true });
      },
    },
  ),
);
