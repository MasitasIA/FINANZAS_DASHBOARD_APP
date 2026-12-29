import type { Category } from "@/types";
import type {
  ClassificationResult,
  MerchantCategoryRule,
  OperationType,
  ParsedFinancialEvent,
} from "./types";
import { normalizeText } from "./money-parser";

interface BuiltinRule {
  id: string;
  patterns: string[];
  /** Nombres/IDs candidatos en el catálogo de categorías de UNPO */
  preferredCategoryIds: string[];
  preferredCategoryNames: string[];
  label: string;
  operationTypes?: OperationType[];
  confidence: number;
}

const BUILTIN_MERCHANT_RULES: BuiltinRule[] = [
  {
    id: "builtin-subscriptions",
    patterns: [
      "netflix",
      "disney",
      "hbo",
      "max",
      "prime video",
      "amazon prime",
      "youtube premium",
      "icloud",
      "google one",
      "chatgpt",
      "openai",
      "apple com",
      "paramount",
      "star+",
      "mubi",
    ],
    preferredCategoryIds: ["cat-subscriptions", "cat-entertainment", "cat-services"],
    preferredCategoryNames: ["suscripciones", "entretenimiento", "servicios"],
    label: "Suscripciones",
    confidence: 0.94,
  },
  {
    id: "builtin-entertainment",
    patterns: [
      "spotify",
      "steam",
      "playstation",
      "xbox",
      "nintendo",
      "cinemark",
      "hoyts",
      "showcase",
      "cine",
      "ticketek",
      "allaccess",
      "movistar arena",
    ],
    preferredCategoryIds: ["cat-entertainment", "cat-subscriptions"],
    preferredCategoryNames: ["entretenimiento", "ocio", "suscripciones"],
    label: "Entretenimiento",
    confidence: 0.92,
  },
  {
    id: "builtin-food",
    patterns: [
      "supermercado",
      "carrefour",
      "coto",
      "jumbo",
      "disco",
      "vea",
      "dia %",
      "dia ",
      "changomas",
      "makro",
      "vital",
      "diarco",
      "pedidosya",
      "rappi",
      "mcdonald",
      "burger king",
      "mostaza",
      "starbucks",
      "havanna",
      "cafeteria",
      "panaderia",
      "verduleria",
      "carniceria",
      "almacen",
      "restaurante",
      "pizzeria",
    ],
    preferredCategoryIds: ["cat-food", "cat-groceries"],
    preferredCategoryNames: ["alimentacion", "comida", "supermercado"],
    label: "Alimentación",
    confidence: 0.91,
  },
  {
    id: "builtin-transport",
    patterns: [
      "ypf",
      "shell",
      "axion",
      "puma energy",
      "combustible",
      "nafta",
      "estacion de servicio",
      "sube",
      "uber",
      "cabify",
      "didi",
      "peaje",
      "telepase",
      "autopista",
      "ausa",
      "colectivo",
      "subte",
      "tren",
      "aerolineas",
      "flybondi",
      "jetsmart",
    ],
    preferredCategoryIds: ["cat-transport"],
    preferredCategoryNames: ["transporte", "movilidad", "combustible"],
    label: "Transporte",
    confidence: 0.91,
  },
  {
    id: "builtin-health",
    patterns: [
      "farmacity",
      "farmacia",
      "dr ahorro",
      "selma",
      "osde",
      "swiss medical",
      "galeno",
      "omint",
      "medife",
      "ioma",
      "hospital",
      "clinica",
      "sanatorio",
      "odontolog",
      "laboratorio",
    ],
    preferredCategoryIds: ["cat-health"],
    preferredCategoryNames: ["salud", "farmacia", "medicina"],
    label: "Salud",
    confidence: 0.92,
  },
  {
    id: "builtin-services",
    patterns: [
      "edesur",
      "edenor",
      "edelap",
      "metrogas",
      "naturgy",
      "camuzzi",
      "aysa",
      "personal flow",
      "flow",
      "fibertel",
      "telecentro",
      "movistar",
      "claro",
      "tuenti",
      "arba",
      "agip",
      "abl",
      "expensas",
      "seguro",
    ],
    preferredCategoryIds: ["cat-services", "cat-housing"],
    preferredCategoryNames: ["servicios", "hogar", "vivienda"],
    label: "Servicios",
    operationTypes: ["service_payment", "automatic_debit"],
    confidence: 0.9,
  },
  {
    id: "builtin-income-yield",
    patterns: ["rendimiento", "fci", "fondo comun", "intereses", "frasco"],
    preferredCategoryIds: ["cat-investments", "cat-other-income"],
    preferredCategoryNames: ["inversiones", "rendimientos", "otros ingresos"],
    label: "Rendimientos",
    operationTypes: ["yield"],
    confidence: 0.92,
  },
  {
    id: "builtin-income-refund",
    patterns: ["reintegro", "cashback", "devolucion", "reembolso"],
    preferredCategoryIds: ["cat-other-income", "cat-refund"],
    preferredCategoryNames: ["reintegros", "otros ingresos", "devoluciones"],
    label: "Reintegro / Devolución",
    operationTypes: ["refund", "cashback"],
    confidence: 0.88,
  },
  {
    id: "builtin-income-salary",
    patterns: ["sueldo", "haberes", "salario", "aguinaldo", "nomina"],
    preferredCategoryIds: ["cat-salary"],
    preferredCategoryNames: ["salario", "sueldo", "ingresos"],
    label: "Salario",
    operationTypes: ["transfer_in"],
    confidence: 0.93,
  },
];

function resolveCategoryInCatalog(
  categories: Category[],
  txType: "income" | "expense" | "transfer",
  preferredIds: string[],
  preferredNames: string[],
): Category | null {
  const compatible = categories.filter(
    (c) => c.type === txType && c.id !== "cat-balance-adjustment",
  );
  if (compatible.length === 0) return null;

  for (const id of preferredIds) {
    const found = compatible.find((c) => c.id === id);
    if (found) return found;
  }

  for (const name of preferredNames) {
    const normTarget = normalizeText(name);
    const found = compatible.find((c) =>
      normalizeText(c.name).includes(normTarget),
    );
    if (found) return found;
  }

  return null;
}

/**
 * Clasifica un evento financiero usando:
 * 1. Reglas aprendidas / personalizadas por el usuario (prioridad absoluta).
 * 2. Reglas determinísticas integradas para comercios y servicios argentinos.
 * 3. Si la confianza es insuficiente, marca `needsReview = true` sin inventar categoría.
 */
export function classifyFinancialEvent(
  event: ParsedFinancialEvent,
  categories: Category[],
  userRules: MerchantCategoryRule[] = [],
): ClassificationResult {
  if (!event.transactionType || event.isRejected) {
    return {
      categoryId: null,
      categoryLabel: null,
      confidence: 0,
      needsReview: true,
    };
  }

  const normalizedMerchant = normalizeText(event.merchant);
  const normalizedSummary = normalizeText(
    `${event.merchant} ${event.sanitizedSummary}`,
  );

  // 1. Prioridad máxima: reglas personalizadas o aprendidas del usuario
  for (const rule of userRules) {
    const normPattern = normalizeText(rule.pattern);
    if (!normPattern) continue;
    if (
      normalizedMerchant.includes(normPattern) ||
      normalizedSummary.includes(normPattern)
    ) {
      const exists = categories.find((c) => c.id === rule.categoryId);
      if (exists) {
        return {
          categoryId: exists.id,
          categoryLabel: exists.name,
          confidence: 0.98,
          matchedRuleId: rule.id,
          needsReview: false,
        };
      }
    }
  }

  // 2. Reglas determinísticas por comercio / palabra clave
  for (const rule of BUILTIN_MERCHANT_RULES) {
    const matchesKeyword = rule.patterns.some((p) => {
      const normP = normalizeText(p);
      return (
        normP.length > 0 &&
        (normalizedMerchant.includes(normP) || normalizedSummary.includes(normP))
      );
    });
    const matchesOp =
      rule.operationTypes?.includes(event.operationType) ?? false;

    if (matchesKeyword || matchesOp) {
      const resolved = resolveCategoryInCatalog(
        categories,
        event.transactionType,
        rule.preferredCategoryIds,
        rule.preferredCategoryNames,
      );
      if (resolved) {
        return {
          categoryId: resolved.id,
          categoryLabel: resolved.name,
          confidence: matchesKeyword ? rule.confidence : 0.82,
          matchedRuleId: rule.id,
          needsReview: false,
        };
      }
      // Si el usuario no tiene esa categoría exacta creada todavía, devolvemos etiqueta sugerida y revisión
      return {
        categoryId: null,
        categoryLabel: rule.label,
        confidence: 0.65,
        matchedRuleId: rule.id,
        needsReview: true,
      };
    }
  }

  // 3. Sin coincidencia suficientemente confiable -> enviar a revisión (nunca inventar)
  return {
    categoryId: null,
    categoryLabel: null,
    confidence: 0.4,
    needsReview: true,
  };
}

/**
 * Construye una regla reutilizable cuando el usuario corrige manualmente
 * la categoría de un comercio detectado.
 */
export function createLearnedRuleFromCorrection(
  merchant: string,
  categoryId: string,
  categoryName?: string,
  operationType?: OperationType,
): MerchantCategoryRule | null {
  const norm = normalizeText(merchant);
  if (norm.length < 2) return null;

  return {
    id: `rule-${norm.replace(/\s+/g, "-")}`,
    pattern: norm,
    categoryId,
    categoryName,
    operationType,
    isUserDefined: true,
    hitCount: 1,
    updatedAt: new Date().toISOString(),
  };
}
