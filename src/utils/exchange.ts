import type { Currency } from "@/types";

export type DollarType = "oficial" | "bolsa" | "blue";

export interface ExchangeRates {
  /** Pesos argentinos por 1 USD (Oficial venta) */
  oficial: number;
  /** Pesos argentinos por 1 USD (MEP / Bolsa venta) */
  bolsa: number;
  /** Pesos argentinos por 1 USD (Blue venta) */
  blue: number;
  /** Pesos argentinos por 1 EUR (venta) */
  eur: number;
  /** Fecha/hora ISO de la última actualización desde API */
  updatedAt?: string;
}

/** Cotizaciones de respaldo si el usuario abre el simulador sin conexión por primera vez */
export const FALLBACK_EXCHANGE_RATES: ExchangeRates = {
  oficial: 1150,
  bolsa: 1200,
  blue: 1230,
  eur: 1250,
};

/**
 * Devuelve cuántos ARS equivale 1 unidad de la moneda indicada,
 * tomando en cuenta el tipo de dólar seleccionado y eventuales overrides manuales.
 */
export function getArsPerUnit(
  currency: Currency,
  rates: ExchangeRates,
  dollarType: DollarType,
  customUsdRate?: number | null,
  customEurRate?: number | null,
): number {
  if (currency === "ARS") return 1;
  if (currency === "USD") {
    if (customUsdRate && customUsdRate > 0) return customUsdRate;
    return rates[dollarType] > 0
      ? rates[dollarType]
      : FALLBACK_EXCHANGE_RATES[dollarType];
  }
  // EUR
  if (customEurRate && customEurRate > 0) return customEurRate;
  if (rates.eur > 0) return rates.eur;
  // Si hay override de USD pero no de EUR, estimar EUR ~ 1.08 USD
  const usdRate = getArsPerUnit("USD", rates, dollarType, customUsdRate, null);
  return Number((usdRate * 1.08).toFixed(2));
}

/**
 * Convierte un monto desde `fromCurrency` hacia `toCurrency` usando ARS como pivote.
 * Si ambas monedas son iguales, devuelve el monto exacto sin alterar decimales.
 */
export function convertCurrency(
  amount: number,
  fromCurrency: Currency,
  toCurrency: Currency,
  rates: ExchangeRates,
  dollarType: DollarType = "oficial",
  customUsdRate?: number | null,
  customEurRate?: number | null,
): number {
  if (!Number.isFinite(amount)) return 0;
  if (fromCurrency === toCurrency) return amount;

  const fromArs = getArsPerUnit(
    fromCurrency,
    rates,
    dollarType,
    customUsdRate,
    customEurRate,
  );
  const toArs = getArsPerUnit(
    toCurrency,
    rates,
    dollarType,
    customUsdRate,
    customEurRate,
  );

  if (toArs <= 0) return amount;
  const amountInArs = amount * fromArs;
  const converted = amountInArs / toArs;

  // Redondear a 2 decimales (centavos) para mostrar importes limpios en USD/EUR/ARS
  return Math.round(converted * 100) / 100;
}
