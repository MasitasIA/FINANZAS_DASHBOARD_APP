import { convertCurrency, type ExchangeRates } from "../exchange";
import { useSimulatorStore } from "@/store/simulator.store";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
  removeItem: jest.fn(() => Promise.resolve()),
}));

const MOCK_RATES: ExchangeRates = {
  oficial: 1000,
  bolsa: 1200,
  blue: 1250,
  eur: 1100,
};

describe("Simulador: Conversión de monedas y sincronización sin duplicados", () => {
  beforeEach(() => {
    useSimulatorStore.getState().resetSimulator();
    useSimulatorStore.getState().setCurrency("ARS");
    useSimulatorStore.getState().setDollarType("oficial");
    useSimulatorStore.getState().setCustomUsdRate(null);
    useSimulatorStore.getState().setCustomEurRate(null);
  });

  describe("1. Conversión con tipo de cambio (ARS ↔ USD ↔ EUR)", () => {
    it("convierte ARS a USD según el tipo de dólar seleccionado (Oficial / MEP / Blue)", () => {
      expect(
        convertCurrency(1200000, "ARS", "USD", MOCK_RATES, "oficial"),
      ).toBe(1200);
      expect(
        convertCurrency(1200000, "ARS", "USD", MOCK_RATES, "bolsa"),
      ).toBe(1000);
      expect(
        convertCurrency(1250000, "ARS", "USD", MOCK_RATES, "blue"),
      ).toBe(1000);
    });

    it("respeta el tipo de cambio manual cuando el usuario lo edita", () => {
      expect(
        convertCurrency(1500000, "ARS", "USD", MOCK_RATES, "oficial", 1500),
      ).toBe(1000);
    });

    it("conserva el monto exacto al volver a la moneda original sin pérdida por redondeo", () => {
      const originalArs = 350000;
      const inUsd = convertCurrency(
        originalArs,
        "ARS",
        "USD",
        MOCK_RATES,
        "bolsa",
      );
      expect(inUsd).toBe(291.67);

      // Como el ítem guarda su moneda original ("ARS"), al volver a "ARS" devuelve exactamente 350000
      const backToArs = convertCurrency(
        originalArs,
        "ARS",
        "ARS",
        MOCK_RATES,
        "bolsa",
      );
      expect(backToArs).toBe(350000);
    });

    it("convierte correctamente entre USD y EUR usando ARS como pivote", () => {
      // 110 USD * 1000 ARS/USD = 110.000 ARS / 1100 ARS/EUR = 100 EUR
      expect(convertCurrency(110, "USD", "EUR", MOCK_RATES, "oficial")).toBe(
        100,
      );
    });
  });

  describe("2. Importación de gastos e ingresos reales sin duplicar y con actualización", () => {
    it("importa los reales una sola vez, agrega solo los faltantes y actualiza montos modificados", () => {
      const store = useSimulatorStore.getState();
      const initialExpenseCount = store.expenses.length;

      // Primera importación: 1 ingreso y 2 gastos reales
      const res1 = store.importItems(
        [{ sourceId: "rec:inc-1", name: "Sueldo", amount: 1500000, currency: "ARS" }],
        [
          { sourceId: "rec:exp-1", name: "Netflix", amount: 15, currency: "USD", tag: "fixed" },
          { sourceId: "inst:1", name: "Cuota: Notebook", amount: 90000, currency: "ARS", tag: "fixed" },
        ],
      );

      expect(res1.addedCount).toBe(3);
      expect(res1.updatedCount).toBe(0);
      expect(useSimulatorStore.getState().expenses).toHaveLength(
        initialExpenseCount + 2,
      );

      // Segunda importación idéntica: no debe duplicar nada
      const res2 = useSimulatorStore.getState().importItems(
        [{ sourceId: "rec:inc-1", name: "Sueldo", amount: 1500000, currency: "ARS" }],
        [
          { sourceId: "rec:exp-1", name: "Netflix", amount: 15, currency: "USD", tag: "fixed" },
          { sourceId: "inst:1", name: "Cuota: Notebook", amount: 90000, currency: "ARS", tag: "fixed" },
        ],
      );

      expect(res2.addedCount).toBe(0);
      expect(res2.updatedCount).toBe(0);
      expect(res2.unchangedCount).toBe(3);
      expect(useSimulatorStore.getState().expenses).toHaveLength(
        initialExpenseCount + 2,
      );

      // Tercera importación: cambia el monto de Netflix (15 -> 18 USD) y aparece 1 gasto real nuevo (Gimnasio)
      const res3 = useSimulatorStore.getState().importItems(
        [{ sourceId: "rec:inc-1", name: "Sueldo", amount: 1500000, currency: "ARS" }],
        [
          { sourceId: "rec:exp-1", name: "Netflix", amount: 18, currency: "USD", tag: "fixed" },
          { sourceId: "inst:1", name: "Cuota: Notebook", amount: 90000, currency: "ARS", tag: "fixed" },
          { sourceId: "rec:exp-2", name: "Gimnasio", amount: 45000, currency: "ARS", tag: "fixed" },
        ],
      );

      expect(res3.addedCount).toBe(1);
      expect(res3.updatedCount).toBe(1);
      expect(res3.unchangedCount).toBe(2);

      const expensesAfter = useSimulatorStore.getState().expenses;
      expect(expensesAfter).toHaveLength(initialExpenseCount + 3);
      const netflix = expensesAfter.find((e) => e.sourceId === "rec:exp-1");
      expect(netflix?.amount).toBe(18);
      expect(netflix?.currency).toBe("USD");
    });
  });
});
