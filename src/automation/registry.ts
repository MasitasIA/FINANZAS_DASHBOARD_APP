import type { FinancialAppDefinition, FinancialAppId } from "./types";

/**
 * Catálogo oficial de aplicaciones financieras argentinas identificadas por
 * sus package names oficiales en Android (no depende solo del nombre visible).
 */
export const SUPPORTED_FINANCIAL_APPS: FinancialAppDefinition[] = [
  {
    id: "mercadopago",
    name: "Mercado Pago",
    shortName: "MP",
    packageNames: ["com.mercadopago.wallet"],
    color: "#009EE3",
    icon: "handshake-outline",
    kind: "wallet",
    defaultCurrency: "ARS",
  },
  {
    id: "uala",
    name: "Ualá",
    shortName: "Ualá",
    packageNames: ["ar.com.bancar.uala"],
    color: "#EF4444",
    icon: "credit-card-outline",
    kind: "wallet",
    defaultCurrency: "ARS",
  },
  {
    id: "naranjax",
    name: "Naranja X",
    shortName: "NX",
    packageNames: ["com.naranjax.app", "com.tarjetanaranja.app"],
    color: "#F97316",
    icon: "wallet-outline",
    kind: "wallet",
    defaultCurrency: "ARS",
  },
  {
    id: "cuentadni",
    name: "Cuenta DNI",
    shortName: "DNI",
    packageNames: ["com.bapro.cuentadni", "ar.com.bancoprovincia.cuentadni"],
    color: "#16A34A",
    icon: "cellphone-check",
    kind: "wallet",
    defaultCurrency: "ARS",
  },
  {
    id: "personalpay",
    name: "Personal Pay",
    shortName: "PPay",
    packageNames: ["com.personal.pay"],
    color: "#0EA5E9",
    icon: "cellphone-wireless",
    kind: "wallet",
    defaultCurrency: "ARS",
  },
  {
    id: "brubank",
    name: "Brubank",
    shortName: "Bru",
    packageNames: ["com.brubank"],
    color: "#7C3AED",
    icon: "bank-outline",
    kind: "bank",
    defaultCurrency: "ARS",
  },
  {
    id: "bancoprovincia",
    name: "Banco Provincia",
    shortName: "BAPRO",
    packageNames: ["ar.com.bancoprovincia.bipmovil"],
    color: "#15803D",
    icon: "bank",
    kind: "bank",
    defaultCurrency: "ARS",
  },
  {
    id: "bna",
    name: "Banco Nación (BNA+)",
    shortName: "BNA+",
    packageNames: ["com.bna.bnamas"],
    color: "#1D4ED8",
    icon: "bank",
    kind: "bank",
    defaultCurrency: "ARS",
  },
  {
    id: "bbva",
    name: "BBVA Argentina",
    shortName: "BBVA",
    packageNames: ["com.bbva.nxt_argentina"],
    color: "#004481",
    icon: "bank",
    kind: "bank",
    defaultCurrency: "ARS",
  },
  {
    id: "galicia",
    name: "Banco Galicia",
    shortName: "Galicia",
    packageNames: ["ar.com.galicia.app", "com.galicia.app"],
    color: "#EA580C",
    icon: "bank",
    kind: "bank",
    defaultCurrency: "ARS",
  },
  {
    id: "santander",
    name: "Santander Argentina",
    shortName: "Santander",
    packageNames: [
      "com.santander.rio.mbanking",
      "ar.com.santander.rio.mbanking",
    ],
    color: "#DC2626",
    icon: "bank",
    kind: "bank",
    defaultCurrency: "ARS",
  },
];

export function getAllFinancialApps(
  customApps: FinancialAppDefinition[] = [],
): FinancialAppDefinition[] {
  return [...SUPPORTED_FINANCIAL_APPS, ...customApps];
}

export function findFinancialAppByPackage(
  packageName: string,
  customApps: FinancialAppDefinition[] = [],
): FinancialAppDefinition | null {
  const clean = packageName.trim().toLowerCase();
  if (!clean) return null;
  for (const app of getAllFinancialApps(customApps)) {
    if (app.packageNames.some((p) => p.toLowerCase() === clean)) {
      return app;
    }
  }
  return null;
}

export function findFinancialAppById(
  appId: FinancialAppId,
  customApps: FinancialAppDefinition[] = [],
): FinancialAppDefinition | null {
  return getAllFinancialApps(customApps).find((a) => a.id === appId) ?? null;
}

export function getAllCandidatePackages(
  customApps: FinancialAppDefinition[] = [],
): string[] {
  const set = new Set<string>();
  for (const app of getAllFinancialApps(customApps)) {
    for (const pkg of app.packageNames) {
      set.add(pkg);
    }
  }
  return Array.from(set);
}
