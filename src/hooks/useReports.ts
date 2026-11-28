import { useQuery } from "@tanstack/react-query";
import { reportsService } from "@/services/reports.service";
import { useReportsStore } from "@/store/reports.store";
import type { Currency } from "@/types";

// ─── Query Keys ──────────────────────────────────────────────────────────────

export const reportKeys = {
  monthly: (year: number, month: number, currency: Currency = "ARS") =>
    ["reports", "monthly", year, month, currency] as const,
  annual: (year: number, currency: Currency = "ARS") =>
    ["reports", "annual", year, currency] as const,
  stats: () => ["reports", "stats"] as const,
};

// ─── Reports Queries ──────────────────────────────────────────────────────────

export function useMonthlyReport() {
  const { selectedYear, selectedMonth, currency } = useReportsStore();

  return useQuery({
    queryKey: reportKeys.monthly(selectedYear, selectedMonth, currency),
    queryFn: () => reportsService.monthly(selectedYear, selectedMonth, currency),
    staleTime: 1000 * 60 * 10, // 10 minutos
  });
}

export function useAnnualReport(year?: number) {
  const { selectedYear, currency } = useReportsStore();
  const targetYear = year ?? selectedYear;

  return useQuery({
    queryKey: reportKeys.annual(targetYear, currency),
    queryFn: () => reportsService.annual(targetYear, currency),
    staleTime: 1000 * 60 * 10, // 10 minutos
  });
}

export function useSystemStats(enabled = true) {
  return useQuery({
    queryKey: reportKeys.stats(),
    queryFn: () => reportsService.stats(),
    enabled,
    staleTime: 1000 * 60 * 10, // 10 minutos
  });
}

