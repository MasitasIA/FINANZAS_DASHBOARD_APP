import {
  FALLBACK_EXCHANGE_RATES,
  type ExchangeRates,
} from "@/utils/exchange";

interface DolarApiQuote {
  casa?: string;
  moneda?: string;
  compra?: number;
  venta?: number;
  fechaActualizacion?: string;
}

const DOLAR_API_URL = "https://dolarapi.com/v1/dolares";
const EUR_API_URL = "https://dolarapi.com/v1/cotizaciones/eur";

export const exchangeService = {
  async fetchRates(): Promise<ExchangeRates> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);

    try {
      const [dolaresRes, eurRes] = await Promise.all([
        fetch(DOLAR_API_URL, { signal: controller.signal }),
        fetch(EUR_API_URL, { signal: controller.signal }).catch(() => null),
      ]);

      if (!dolaresRes.ok) {
        throw new Error(`DolarApi HTTP ${dolaresRes.status}`);
      }

      const dolares = (await dolaresRes.json()) as DolarApiQuote[];
      const findRate = (casa: string, fallback: number): number => {
        const quote = dolares.find(
          (q) => q.casa?.toLowerCase() === casa.toLowerCase(),
        );
        const val = Number(quote?.venta ?? quote?.compra ?? 0);
        return Number.isFinite(val) && val > 0 ? val : fallback;
      };

      const oficial = findRate("oficial", FALLBACK_EXCHANGE_RATES.oficial);
      const bolsa = findRate("bolsa", FALLBACK_EXCHANGE_RATES.bolsa);
      const blue = findRate("blue", FALLBACK_EXCHANGE_RATES.blue);

      let eur = Number((oficial * 1.08).toFixed(2));
      if (eurRes && eurRes.ok) {
        const eurQuote = (await eurRes.json()) as DolarApiQuote;
        const eurVal = Number(eurQuote?.venta ?? eurQuote?.compra ?? 0);
        if (Number.isFinite(eurVal) && eurVal > 0) {
          eur = eurVal;
        }
      }

      const updatedAt =
        dolares.find((q) => q.casa === "oficial")?.fechaActualizacion ||
        new Date().toISOString();

      return {
        oficial,
        bolsa,
        blue,
        eur,
        updatedAt,
      };
    } finally {
      clearTimeout(timeout);
    }
  },
};
