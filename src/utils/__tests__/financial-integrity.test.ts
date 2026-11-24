import {
  toCents,
  fromCents,
  addCents,
  subtractCents,
  splitInstallments,
  calculateInterest,
} from "../money";
import {
  toCamelCaseAccount,
  toCamelCaseTransaction,
  toCamelCaseBudget,
  toCamelCaseStatement,
} from "../../../worker/src/lib/formatters";

describe("Integridad Financiera, Migración a Centavos y Reglas de Negocio (UNPO Finance)", () => {
  describe("1. Migración REAL → INTEGER (centavos) y consistencia retrocompatible", () => {
    it("migra registros antiguos sin balance_cents convirtiendo REAL a centavos exactos", () => {
      const legacyAccountRow = {
        id: "acc-legacy-1",
        name: "Caja de Ahorro Legacy",
        type: "savings",
        currency: "ARS",
        balance: 19.99,
        balance_cents: null,
        credit_limit: 500000.5,
        credit_limit_cents: null,
        color: "#e23d28",
        icon: "bank",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      };

      const mapped = toCamelCaseAccount(legacyAccountRow)!;
      expect(mapped).not.toBeNull();
      expect(mapped.balanceCents).toBe(1999);
      expect(mapped.balance).toBe(19.99);
      expect(mapped.creditLimitCents).toBe(50000050);
      expect(mapped.creditLimit).toBe(500000.5);
    });

    it("prioriza siempre el campo INTEGER (amount_cents) frente a float REAL en transacciones", () => {
      const txRow = {
        id: "tx-100",
        user_id: "user-1",
        account_id: "acc-1",
        category_id: "cat-other-exp",
        type: "expense",
        amount: 0.1 + 0.2, // IEEE 754 float impreciso: 0.30000000000000004
        amount_cents: 30,
        currency: "ARS",
        description: "Café",
        date: "2026-11-12",
        idempotency_key: "idem-cafe-001",
        statement_id: "stmt-1",
        category_name_snapshot: "Cafetería Personalizada",
        category_icon_snapshot: "coffee",
        category_color_snapshot: "#8b5cf6",
        created_at: "2026-11-12T10:00:00Z",
        updated_at: "2026-11-12T10:00:00Z",
      };

      const mapped = toCamelCaseTransaction(txRow)!;
      expect(mapped).not.toBeNull();
      expect(mapped.amountCents).toBe(30);
      expect(mapped.amount).toBe(0.3);
      expect(mapped.idempotencyKey).toBe("idem-cafe-001");
      expect(mapped.statementId).toBe("stmt-1");
      expect(mapped.categoryNameSnapshot).toBe("Cafetería Personalizada");
      expect(mapped.categoryIconSnapshot).toBe("coffee");
      expect(mapped.categoryColorSnapshot).toBe("#8b5cf6");
    });

    it("simula con exactitud los triggers SQL de inserción, transferencia, actualización y reversión", () => {
      // Estado inicial en centavos enteros
      let originBalanceCents = toCents(150000.75); // 15000075
      let destBalanceCents = toCents(25000.25); // 2500025
      let goalCurrentCents = toCents(10000); // 1000000

      // 1. Transferencia entre cuentas de $45.500,50
      const transferCents = toCents(45500.5);
      originBalanceCents -= transferCents;
      destBalanceCents += transferCents;

      expect(fromCents(originBalanceCents)).toBe(104500.25);
      expect(fromCents(destBalanceCents)).toBe(70500.75);
      // La suma total de dinero en el sistema se conserva al centavo
      expect(originBalanceCents + destBalanceCents).toBe(17500100);

      // 2. Aporte a meta desde cuenta origen ($14.500,25)
      const goalContribCents = toCents(14500.25);
      originBalanceCents -= goalContribCents;
      goalCurrentCents += goalContribCents;

      expect(fromCents(originBalanceCents)).toBe(90000);
      expect(fromCents(goalCurrentCents)).toBe(24500.25);

      // 3. Reversión (DELETE trigger) del aporte a meta
      originBalanceCents += goalContribCents;
      goalCurrentCents = Math.max(0, goalCurrentCents - goalContribCents);

      expect(fromCents(originBalanceCents)).toBe(104500.25);
      expect(fromCents(goalCurrentCents)).toBe(10000);
    });
  });

  describe("2. Presupuestos Mensuales con Comparación Mes a Mes (MoM)", () => {
    it("calcula correctamente el porcentaje de uso y la variación porcentual contra el mes anterior", () => {
      const budgetRow = {
        id: "bdg-1",
        user_id: "user-1",
        category_id: "cat-food",
        category_name: "Comida",
        category_icon: "food-fork-drink",
        category_color: "#f97066",
        currency: "ARS",
        amount_cents: toCents(200000), // Límite $200.000
        spent_amount_cents: toCents(150000), // Gastado este mes: $150.000 (75%)
        prev_spent_amount_cents: toCents(120000), // Gastado mes pasado: $120.000 (+25% MoM)
        created_at: "2026-11-01T00:00:00Z",
        updated_at: "2026-11-01T00:00:00Z",
      };

      const mapped = toCamelCaseBudget(budgetRow)!;
      expect(mapped).not.toBeNull();
      expect(mapped.amount).toBe(200000);
      expect(mapped.spentAmount).toBe(150000);
      expect(mapped.previousSpentAmount).toBe(120000);
      expect(mapped.percentage).toBe(75);
      expect(mapped.momChangePercent).toBe(25);
    });
  });

  describe("3. Tarjetas de Crédito: Cuotas, Resúmenes e Historial de Pagos Parciales/Totales", () => {
    it("mapea un resumen con su historial individual de pagos parciales y totales sin duplicación contable", () => {
      const stmtRow = {
        id: "stmt-nov-2026",
        user_id: "user-1",
        account_id: "card-visa",
        period_start: "2026-10-25",
        closing_date: "2026-11-24",
        due_date: "2026-12-05",
        previous_balance_cents: 0,
        charges_cents: toCents(80000),
        installments_cents: toCents(40000),
        interest_cents: 0,
        total_due_cents: toCents(120000),
        minimum_due_cents: toCents(12000),
        paid_amount_cents: toCents(120000),
        status: "paid_full",
        created_at: "2026-11-24T00:00:00Z",
        updated_at: "2026-12-02T00:00:00Z",
      };

      const rawPayments = [
        {
          id: "pay-1",
          user_id: "user-1",
          statement_id: "stmt-nov-2026",
          account_id: "card-visa",
          from_account_id: "acc-bank",
          from_account_name: "Banco Galicia",
          transaction_id: "tx-pay-1",
          amount_cents: toCents(50000),
          currency: "ARS",
          payment_type: "partial",
          date: "2026-11-28",
          note: "Adelanto parcial",
          created_at: "2026-11-28T10:00:00Z",
        },
        {
          id: "pay-2",
          user_id: "user-1",
          statement_id: "stmt-nov-2026",
          account_id: "card-visa",
          from_account_id: "acc-bank",
          from_account_name: "Banco Galicia",
          transaction_id: "tx-pay-2",
          amount_cents: toCents(70000),
          currency: "ARS",
          payment_type: "full",
          date: "2026-12-02",
          note: "Cancelación saldo restante",
          created_at: "2026-12-02T14:00:00Z",
        },
      ];

      const stmt = toCamelCaseStatement(stmtRow, rawPayments)!;
      expect(stmt).not.toBeNull();
      expect(stmt.charges).toBe(80000);
      expect(stmt.installments).toBe(40000);
      expect(stmt.totalDue).toBe(120000);
      expect(stmt.paidAmount).toBe(120000);
      expect(stmt.payments).toHaveLength(2);

      const sumPaymentsCents = (stmt.payments ?? []).reduce(
        (acc: number, p: any) => acc + p.amountCents,
        0,
      );
      expect(sumPaymentsCents).toBe(stmt.paidAmountCents);
    });

    it("distribuye compras en cuotas con recargo sin perder ni un centavo", () => {
      const cashPriceCents = toCents(100000);
      const totalFinancedCents = toCents(135000);
      const installments = splitInstallments(totalFinancedCents, 6);
      const interestInfo = calculateInterest(cashPriceCents, totalFinancedCents);

      expect(installments).toHaveLength(6);
      const sumInstallments = addCents(...installments);
      expect(sumInstallments).toBe(totalFinancedCents);
      expect(interestInfo.interestCents).toBe(
        subtractCents(totalFinancedCents, cashPriceCents),
      );
      expect(interestInfo.surchargePercent).toBe(35);
    });
  });
});
