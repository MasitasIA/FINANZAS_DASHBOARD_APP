import { parseFinancialNotification } from "@/automation/adapters";
import {
  classifyFinancialEvent,
  createLearnedRuleFromCorrection,
} from "@/automation/classifier";
import {
  buildAutomationIdempotencyKey,
  checkForDuplicateNotification,
} from "@/automation/deduplicator";
import {
  extractMonetaryAmount,
  extractNotificationDate,
  isSensitiveOrNonFinancialNotification,
} from "@/automation/money-parser";
import { processRawNotification } from "@/automation/processor";
import type {
  AutomationAppConfig,
  DetectedNotificationRecord,
  RawFinancialNotification,
} from "@/automation/types";
import type { Account, Category, Transaction } from "@/types";

jest.mock("@/services/transactions.service", () => ({
  transactionsService: {
    create: jest.fn(),
  },
}));

const MOCK_CATEGORIES: Category[] = [
  {
    id: "cat-subscriptions",
    name: "Suscripciones",
    icon: "television-play",
    color: "#8b5cf6",
    type: "expense",
    isDefault: true,
  },
  {
    id: "cat-entertainment",
    name: "Entretenimiento",
    icon: "music",
    color: "#ec4899",
    type: "expense",
    isDefault: true,
  },
  {
    id: "cat-food",
    name: "Alimentación",
    icon: "food",
    color: "#f59e0b",
    type: "expense",
    isDefault: true,
  },
  {
    id: "cat-transport",
    name: "Transporte",
    icon: "car",
    color: "#3b82f6",
    type: "expense",
    isDefault: true,
  },
  {
    id: "cat-health",
    name: "Salud",
    icon: "medical-bag",
    color: "#10b981",
    type: "expense",
    isDefault: true,
  },
  {
    id: "cat-services",
    name: "Servicios",
    icon: "lightning-bolt",
    color: "#06b6d4",
    type: "expense",
    isDefault: true,
  },
  {
    id: "cat-investments",
    name: "Inversiones",
    icon: "chart-line",
    color: "#16a34a",
    type: "income",
    isDefault: true,
  },
  {
    id: "cat-other-income",
    name: "Otros ingresos",
    icon: "cash-plus",
    color: "#22c55e",
    type: "income",
    isDefault: true,
  },
];

const MOCK_ACCOUNTS: Account[] = [
  {
    id: "acc-mp",
    name: "Mercado Pago",
    type: "checking",
    currency: "ARS",
    balance: 150000,
    balanceCents: 15000000,
    color: "#009EE3",
    icon: "wallet",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "acc-galicia-usd",
    name: "Galicia USD",
    type: "savings",
    currency: "USD",
    balance: 500,
    balanceCents: 50000,
    color: "#EA580C",
    icon: "bank",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
];

describe("Lector inteligente de notificaciones financieras", () => {
  describe("1. Interpretación de importes argentinos e internacionales", () => {
    it("extrae importes argentinos con punto de miles y coma decimal", () => {
      expect(extractMonetaryAmount("Realizaste un pago de $12.500 a Netflix")).toMatchObject({
        amount: 12500,
        amountCents: 1250000,
        currency: "ARS",
      });
      expect(extractMonetaryAmount("Pagaste $ 1.250.000,75 en Frávega")).toMatchObject({
        amount: 1250000.75,
        amountCents: 125000075,
        currency: "ARS",
      });
      expect(extractMonetaryAmount("Débito de ARS 8.450,50 en Edesur")).toMatchObject({
        amount: 8450.5,
        amountCents: 845050,
        currency: "ARS",
      });
    });

    it("extrae USD y EUR correctamente", () => {
      expect(extractMonetaryAmount("Consumo aprobado USD 49.99 en OpenAI")).toMatchObject({
        amount: 49.99,
        amountCents: 4999,
        currency: "USD",
      });
      expect(extractMonetaryAmount("Compra por U$S 150,00 en Amazon")).toMatchObject({
        amount: 150,
        amountCents: 15000,
        currency: "USD",
      });
      expect(extractMonetaryAmount("Pago de € 15,90 en Spotify")).toMatchObject({
        amount: 15.9,
        amountCents: 1590,
        currency: "EUR",
      });
    });

    it("nunca inventa un importe cuando el mensaje no tiene cifra monetaria", () => {
      expect(extractMonetaryAmount("Tu resumen mensual ya está disponible")).toBeNull();
    });
  });

  describe("2. Diferentes formatos de fechas", () => {
    it("extrae fechas DD/MM/YYYY, YYYY-MM-DD y usa postTime GMT-3 como fallback", () => {
      expect(extractNotificationDate("Pago realizado el 05/03/2026", 0)).toBe("2026-03-05");
      expect(extractNotificationDate("Operación 2026-11-20 confirmada", 0)).toBe("2026-11-20");
      // 2026-06-15T01:30:00Z -> en Buenos Aires (GMT-3) todavía es 2026-06-14 22:30
      const utcMs = Date.parse("2026-06-15T01:30:00Z");
      expect(extractNotificationDate("Pagaste $5.000 en Coto", utcMs)).toBe("2026-06-14");
    });
  });

  describe("3. Privacidad y filtro anti-OTP / no financieros", () => {
    it("bloquea códigos OTP, tokens 2FA, inicios de sesión y promociones", () => {
      expect(
        isSensitiveOrNonFinancialNotification(
          "Mercado Pago",
          "Tu código de verificación es 482910. No compartas este código.",
        ),
      ).toBe(true);
      expect(
        isSensitiveOrNonFinancialNotification(
          "Galicia",
          "Token de seguridad: 991234 para confirmar acceso",
        ),
      ).toBe(true);
      expect(
        isSensitiveOrNonFinancialNotification(
          "Ualá",
          "¡Aprovechá 6 cuotas sin interés y ganá hasta $50.000!",
        ),
      ).toBe(true);
    });
  });

  describe("4. Aplicaciones compatibles (adaptadores por packageName)", () => {
    const baseTime = Date.parse("2026-06-15T15:00:00Z");

    const cases: {
      pkg: string;
      expectedAppId: string;
      text: string;
      expectedType: "income" | "expense" | null;
      expectedAmount: number;
    }[] = [
      {
        pkg: "com.mercadopago.wallet",
        expectedAppId: "mercadopago",
        text: "Realizaste un pago de $12.500 a Netflix",
        expectedType: "expense",
        expectedAmount: 12500,
      },
      {
        pkg: "ar.com.bancar.uala",
        expectedAppId: "uala",
        text: "Compra aprobada en Carrefour por $28.400,50",
        expectedType: "expense",
        expectedAmount: 28400.5,
      },
      {
        pkg: "com.naranjax.app",
        expectedAppId: "naranjax",
        text: "Pagaste en YPF $45.000 con tu tarjeta",
        expectedType: "expense",
        expectedAmount: 45000,
      },
      {
        pkg: "com.bapro.cuentadni",
        expectedAppId: "cuentadni",
        text: "Pagaste con QR en Farmacity por $9.200",
        expectedType: "expense",
        expectedAmount: 9200,
      },
      {
        pkg: "com.personal.pay",
        expectedAppId: "personalpay",
        text: "Te reintegramos $3.500 por tu compra en supermercado",
        expectedType: "income",
        expectedAmount: 3500,
      },
      {
        pkg: "com.brubank",
        expectedAppId: "brubank",
        text: "Recibiste una transferencia de Juan Pérez por $120.000",
        expectedType: "income",
        expectedAmount: 120000,
      },
      {
        pkg: "ar.com.bancoprovincia.bipmovil",
        expectedAppId: "bancoprovincia",
        text: "Débito automático de $18.900 en Edesur",
        expectedType: "expense",
        expectedAmount: 18900,
      },
      {
        pkg: "com.bna.bnamas",
        expectedAppId: "bna",
        text: "Transferiste $30.000 a María López",
        expectedType: "expense",
        expectedAmount: 30000,
      },
      {
        pkg: "com.bbva.nxt_argentina",
        expectedAppId: "bbva",
        text: "Consumo de tarjeta en Spotify por $6.999",
        expectedType: "expense",
        expectedAmount: 6999,
      },
      {
        pkg: "ar.com.galicia.app",
        expectedAppId: "galicia",
        text: "Te devolvimos $14.000 por anulación de compra",
        expectedType: "income",
        expectedAmount: 14000,
      },
      {
        pkg: "com.santander.rio.mbanking",
        expectedAppId: "santander",
        text: "Consumo aprobado en Shell por $32.000",
        expectedType: "expense",
        expectedAmount: 32000,
      },
    ];

    it.each(cases)(
      "interpreta notificación de $expectedAppId ($pkg)",
      ({ pkg, expectedAppId, text, expectedType, expectedAmount }) => {
        const parsed = parseFinancialNotification({
          id: `n-${expectedAppId}`,
          notificationKey: `k-${expectedAppId}`,
          packageName: pkg,
          title: expectedAppId,
          text,
          postTime: baseTime,
        });
        expect(parsed).not.toBeNull();
        expect(parsed?.appId).toBe(expectedAppId);
        expect(parsed?.transactionType).toBe(expectedType);
        expect(parsed?.amount).toBe(expectedAmount);
      },
    );

    it("detecta rendimientos y pagos rechazados correctamente", () => {
      const yieldEvent = parseFinancialNotification({
        id: "n-yield",
        notificationKey: "k-yield",
        packageName: "com.mercadopago.wallet",
        title: "Mercado Pago",
        text: "Generaste $2.450,30 de rendimientos con tu dinero invertido",
        postTime: baseTime,
      });
      expect(yieldEvent?.operationType).toBe("yield");
      expect(yieldEvent?.transactionType).toBe("income");

      const rejected = parseFinancialNotification({
        id: "n-rej",
        notificationKey: "k-rej",
        packageName: "com.mercadopago.wallet",
        title: "Mercado Pago",
        text: "Tu pago de $12.500 a Netflix fue rechazado por saldo insuficiente",
        postTime: baseTime,
      });
      expect(rejected?.operationType).toBe("payment_rejected");
      expect(rejected?.isRejected).toBe(true);
      expect(rejected?.transactionType).toBeNull();
    });
  });

  describe("5. Clasificación inteligente y aprendizaje de correcciones", () => {
    it("clasifica Netflix en Suscripciones y aprende correcciones del usuario", () => {
      const parsed = parseFinancialNotification({
        id: "n-nf",
        notificationKey: "k-nf",
        packageName: "com.mercadopago.wallet",
        title: "Mercado Pago",
        text: "Realizaste un pago de $12.500 a Netflix",
        postTime: Date.parse("2026-06-15T15:00:00Z"),
      })!;

      const res = classifyFinancialEvent(parsed, MOCK_CATEGORIES);
      expect(res.categoryId).toBe("cat-subscriptions");
      expect(res.needsReview).toBe(false);

      // Comercio desconocido va a revisión, luego aprende regla del usuario
      const unknownParsed = parseFinancialNotification({
        id: "n-unk",
        notificationKey: "k-unk",
        packageName: "com.mercadopago.wallet",
        title: "Mercado Pago",
        text: "Pagaste $7.500 en Kiosco Don Pepe",
        postTime: Date.parse("2026-06-15T15:00:00Z"),
      })!;

      const beforeRule = classifyFinancialEvent(unknownParsed, MOCK_CATEGORIES);
      expect(beforeRule.needsReview).toBe(true);
      expect(beforeRule.categoryId).toBeNull();

      const learned = createLearnedRuleFromCorrection(
        unknownParsed.merchant,
        "cat-food",
        "Alimentación",
      )!;
      const afterRule = classifyFinancialEvent(unknownParsed, MOCK_CATEGORIES, [
        learned,
      ]);
      expect(afterRule.categoryId).toBe("cat-food");
      expect(afterRule.needsReview).toBe(false);
      expect(afterRule.confidence).toBeGreaterThanOrEqual(0.95);
    });
  });

  describe("6. Detección de duplicados y compras distintas", () => {
    const t0 = Date.parse("2026-06-15T15:00:00Z");

    it("bloquea reintentos / notificaciones repetidas pero permite dos compras reales separadas", () => {
      const first = parseFinancialNotification({
        id: "n-1",
        notificationKey: "k-1",
        packageName: "com.mercadopago.wallet",
        title: "Mercado Pago",
        text: "Realizaste un pago de $12.500 a Netflix",
        postTime: t0,
      })!;

      const existingRecord: DetectedNotificationRecord = {
        id: "rec_n-1",
        userId: "user-1",
        rawId: "n-1",
        notificationKey: "k-1",
        contentHash: first.contentHash,
        appId: first.appId,
        appName: first.appName,
        operationType: first.operationType,
        transactionType: first.transactionType,
        amount: first.amount,
        amountCents: first.amountCents,
        currency: first.currency,
        merchant: first.merchant,
        date: first.date,
        timestamp: t0,
        confidence: 0.95,
        needsReview: false,
        status: "auto_registered",
        sanitizedSummary: first.sanitizedSummary,
        createdAt: new Date(t0).toISOString(),
      };

      // Misma notificación 2 minutos después (reintento / agrupada) -> duplicado
      const retry = parseFinancialNotification({
        id: "n-2",
        notificationKey: "k-2",
        packageName: "com.mercadopago.wallet",
        title: "Mercado Pago",
        text: "Realizaste un pago de $12.500 a Netflix",
        postTime: t0 + 2 * 60 * 1000,
      })!;
      expect(
        checkForDuplicateNotification(retry, [existingRecord], []).isDuplicate,
      ).toBe(true);

      // Compra legítima en otro horario (3 horas después) -> NO duplicado
      const laterPurchase = parseFinancialNotification({
        id: "n-3",
        notificationKey: "k-3",
        packageName: "com.mercadopago.wallet",
        title: "Mercado Pago",
        text: "Realizaste un pago de $12.500 a Netflix",
        postTime: t0 + 3 * 60 * 60 * 1000,
      })!;
      expect(
        checkForDuplicateNotification(laterPurchase, [existingRecord], [])
          .isDuplicate,
      ).toBe(false);
    });

    it("asocia y evita duplicar un movimiento ya registrado manualmente", () => {
      const parsed = parseFinancialNotification({
        id: "n-man",
        notificationKey: "k-man",
        packageName: "com.mercadopago.wallet",
        title: "Mercado Pago",
        text: "Pagaste $12.500 a Netflix",
        postTime: t0,
      })!;

      const manualTx: Transaction = {
        id: "tx-manual-1",
        accountId: "acc-mp",
        categoryId: "cat-subscriptions",
        type: "expense",
        amount: 12500,
        amountCents: 1250000,
        currency: "ARS",
        description: "Netflix",
        date: "2026-06-15",
        createdAt: new Date(t0 - 2 * 60 * 1000).toISOString(),
        updatedAt: new Date(t0 - 2 * 60 * 1000).toISOString(),
      };

      const check = checkForDuplicateNotification(
        parsed,
        [],
        [manualTx],
        "acc-mp",
      );
      expect(check.isDuplicate).toBe(true);
      expect(check.matchedTransactionId).toBe("tx-manual-1");
      expect(buildAutomationIdempotencyKey(parsed)).toContain("auto-mercadopago-");
    });
  });

  describe("7. Pipeline end-to-end: modalidades, permisos revocados y pagos rechazados", () => {
    const rawNetflix: RawFinancialNotification = {
      id: "e2e-1",
      notificationKey: "key-e2e-1",
      packageName: "com.mercadopago.wallet",
      title: "Mercado Pago",
      text: "Realizaste un pago de $12.500 a Netflix",
      postTime: Date.parse("2026-06-15T15:00:00Z"),
    };

    it("en modo automático registra vía createTransaction con idempotencyKey", async () => {
      const createMock = jest.fn().mockResolvedValue({
        success: true,
        data: { id: "tx-auto-1" },
      });
      const configs: Record<string, AutomationAppConfig> = {
        mercadopago: {
          appId: "mercadopago",
          authorized: true,
          mode: "auto",
          defaultAccountId: "acc-mp",
        },
      };

      const outcome = await processRawNotification(rawNetflix, {
        userId: "user-A",
        appConfigs: configs,
        customApps: [],
        merchantRules: [],
        existingRecords: [],
        existingTransactions: [],
        accounts: MOCK_ACCOUNTS,
        categories: MOCK_CATEGORIES,
        createTransaction: createMock,
      });

      expect(outcome.didCreateTransaction).toBe(true);
      expect(outcome.record?.status).toBe("auto_registered");
      expect(outcome.record?.registeredTransactionId).toBe("tx-auto-1");
      expect(createMock).toHaveBeenCalledTimes(1);
      expect(createMock).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: "acc-mp",
          categoryId: "cat-subscriptions",
          type: "expense",
          amount: 12500,
          amountCents: 1250000,
          currency: "ARS",
          description: "Netflix",
        }),
      );
    });

    it("en modo confirmación y manual no crea transacción automáticamente", async () => {
      const createMock = jest.fn();

      const confirmOutcome = await processRawNotification(rawNetflix, {
        userId: "user-A",
        appConfigs: {
          mercadopago: {
            appId: "mercadopago",
            authorized: true,
            mode: "confirm",
            defaultAccountId: "acc-mp",
          },
        },
        customApps: [],
        merchantRules: [],
        existingRecords: [],
        existingTransactions: [],
        accounts: MOCK_ACCOUNTS,
        categories: MOCK_CATEGORIES,
        createTransaction: createMock,
      });
      expect(confirmOutcome.didCreateTransaction).toBe(false);
      expect(confirmOutcome.record?.status).toBe("pending_confirmation");

      const manualOutcome = await processRawNotification(rawNetflix, {
        userId: "user-A",
        appConfigs: {
          mercadopago: {
            appId: "mercadopago",
            authorized: true,
            mode: "manual",
            defaultAccountId: "acc-mp",
          },
        },
        customApps: [],
        merchantRules: [],
        existingRecords: [],
        existingTransactions: [],
        accounts: MOCK_ACCOUNTS,
        categories: MOCK_CATEGORIES,
        createTransaction: createMock,
      });
      expect(manualOutcome.didCreateTransaction).toBe(false);
      expect(manualOutcome.record?.status).toBe("proposal");
      expect(createMock).not.toHaveBeenCalled();
    });

    it("ignora notificaciones si la app no está autorizada o fue revocada", async () => {
      const createMock = jest.fn();
      const outcome = await processRawNotification(rawNetflix, {
        userId: "user-A",
        appConfigs: {
          mercadopago: {
            appId: "mercadopago",
            authorized: false,
            mode: "auto",
            defaultAccountId: "acc-mp",
          },
        },
        customApps: [],
        merchantRules: [],
        existingRecords: [],
        existingTransactions: [],
        accounts: MOCK_ACCOUNTS,
        categories: MOCK_CATEGORIES,
        createTransaction: createMock,
      });

      expect(outcome.record).toBeNull();
      expect(outcome.didCreateTransaction).toBe(false);
      expect(createMock).not.toHaveBeenCalled();
    });

    it("registra pagos rechazados solo en historial sin descontar saldo", async () => {
      const createMock = jest.fn();
      const outcome = await processRawNotification(
        {
          ...rawNetflix,
          id: "e2e-rej",
          text: "Tu pago de $12.500 a Netflix fue rechazado",
        },
        {
          userId: "user-A",
          appConfigs: {
            mercadopago: {
              appId: "mercadopago",
              authorized: true,
              mode: "auto",
              defaultAccountId: "acc-mp",
            },
          },
          customApps: [],
          merchantRules: [],
          existingRecords: [],
          existingTransactions: [],
          accounts: MOCK_ACCOUNTS,
          categories: MOCK_CATEGORIES,
          createTransaction: createMock,
        },
      );

      expect(outcome.didCreateTransaction).toBe(false);
      expect(outcome.record?.status).toBe("rejected_payment");
      expect(createMock).not.toHaveBeenCalled();
    });
  });
});
