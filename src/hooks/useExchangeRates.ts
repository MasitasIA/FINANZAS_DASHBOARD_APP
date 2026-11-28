import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { exchangeService } from "@/services/exchange.service";
import { useSimulatorStore } from "@/store/simulator.store";
import { FALLBACK_EXCHANGE_RATES, type ExchangeRates } from "@/utils/exchange";

export const EXCHANGE_RATES_KEY = ["exchange-rates"] as const;

export function useExchangeRates() {
  const lastApiRates = useSimulatorStore((s) => s.lastApiRates);
  const setLastApiRates = useSimulatorStore((s) => s.setLastApiRates);

  const query = useQuery<ExchangeRates>({
    queryKey: EXCHANGE_RATES_KEY,
    queryFn: () => exchangeService.fetchRates(),
    staleTime: 1000 * 60 * 15, // 15 minutos
    gcTime: 1000 * 60 * 60, // 1 hora
    retry: 1,
  });

  useEffect(() => {
    if (query.data) {
      setLastApiRates(query.data);
    }
  }, [query.data, setLastApiRates]);

  const effectiveRates: ExchangeRates =
    query.data ?? lastApiRates ?? FALLBACK_EXCHANGE_RATES;

  return {
    ...query,
    rates: effectiveRates,
    isLive: Boolean(query.data),
  };
}
