import Constants from "expo-constants";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform, Share } from "react-native";
import { api } from "@/lib/api";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import appConfig from "../../app.json";

export type ErrorLogSeverity = "error" | "warning" | "fatal";

export interface AppErrorLogEntry {
  id: string;
  userId: string;
  userEmail?: string | null;
  screenName: string;
  errorMessage: string;
  errorStack?: string | null;
  severity: ErrorLogSeverity;
  platform: string;
  appVersion?: string | null;
  metadata?: string | null;
  resolved: boolean;
  resolvedAt?: string | null;
  occurredAt: string;
  createdAt: string;
}

export interface ErrorLogsTrendPoint {
  date: string;
  label: string;
  count: number;
}

export interface ErrorLogsSummary {
  total: number;
  unresolvedCount: number;
  todayCount: number;
  last7DaysCount: number;
  fatalCount: number;
  topScreen: { name: string; count: number } | null;
  trend7Days: ErrorLogsTrendPoint[];
  screens: string[];
}

export interface AdminErrorLogsResponse {
  logs: AppErrorLogEntry[];
  summary: ErrorLogsSummary;
}

export interface ErrorLogsFilterParams {
  severity?: "all" | ErrorLogSeverity;
  platform?: "all" | "android" | "ios" | "web";
  status?: "all" | "open" | "resolved";
  screen?: string;
  q?: string;
  limit?: number;
}

export interface LogAppErrorParams {
  screenName?: string;
  error: unknown;
  severity?: ErrorLogSeverity;
  metadata?: Record<string, unknown>;
}

const SCREEN_LABEL_MAP: Record<string, string> = {
  "/": "Inicio",
  "/index": "Inicio",
  "/accounts": "Cuentas",
  "/accounts/new": "Nueva cuenta",
  "/calendar": "Calendario",
  "/simulator": "Simulador",
  "/reports": "Reportes",
  "/activity": "Movimientos",
  "/budgets": "Presupuestos",
  "/goals": "Metas",
  "/goals/new": "Nueva meta",
  "/categories": "Categorías",
  "/networth": "Patrimonio",
  "/automation": "Automatización de movimientos",
  "/recurring": "Automático",
  "/transaction/new": "Nuevo movimiento",
  "/login": "Inicio de sesión",
  "/admin/errors": "Panel de errores",
};

let currentActiveScreen = "Inicio";
const recentFingerprints = new Map<string, number>();
const DEDUPE_WINDOW_MS = 30_000;

export function setCurrentErrorScreen(pathname: string): void {
  const clean = (pathname || "/").trim();
  if (SCREEN_LABEL_MAP[clean]) {
    currentActiveScreen = SCREEN_LABEL_MAP[clean];
    return;
  }
  if (clean.startsWith("/accounts/")) {
    currentActiveScreen = "Detalle de cuenta";
    return;
  }
  if (clean.startsWith("/goals/")) {
    currentActiveScreen = "Detalle de meta";
    return;
  }
  currentActiveScreen = clean.replace(/^\//, "") || "Inicio";
}

export function getCurrentErrorScreen(): string {
  return currentActiveScreen;
}

function extractMessageAndStack(err: unknown): {
  message: string;
  stack?: string;
} {
  if (err instanceof Error) {
    return {
      message: err.message || err.name || "Error desconocido",
      stack: err.stack,
    };
  }
  if (typeof err === "string") {
    return { message: err };
  }
  try {
    return { message: JSON.stringify(err) };
  } catch {
    return { message: "Error inesperado en la aplicación" };
  }
}

export async function logAppError({
  screenName,
  error,
  severity = "error",
  metadata,
}: LogAppErrorParams): Promise<void> {
  try {
    if (isFirebaseConfigured && !auth.currentUser) return;

    const { message, stack } = extractMessageAndStack(error);
    const resolvedScreen = (screenName || currentActiveScreen || "Inicio").slice(
      0,
      120,
    );
    const cleanMessage = message.slice(0, 500);

    const fp = `${resolvedScreen}|${cleanMessage}`;
    const now = Date.now();
    const lastSent = recentFingerprints.get(fp);
    if (lastSent && now - lastSent < DEDUPE_WINDOW_MS) {
      return;
    }
    recentFingerprints.set(fp, now);
    if (recentFingerprints.size > 50) {
      const oldestKey = recentFingerprints.keys().next().value;
      if (oldestKey) recentFingerprints.delete(oldestKey);
    }

    const appVersion =
      appConfig.expo.version ?? Constants.expoConfig?.version ?? "1.0.0";

    await api.post("/error-logs", {
      screenName: resolvedScreen,
      errorMessage: cleanMessage,
      errorStack: stack ? stack.slice(0, 2000) : undefined,
      severity,
      platform: Platform.OS,
      appVersion,
      metadata,
      occurredAt: new Date(now).toISOString(),
    });
  } catch {
    // Silencioso
  }
}

export function formatErrorReportText(entry: AppErrorLogEntry): string {
  return [
    `[UNPO Error Report]`,
    `ID: ${entry.id}`,
    `Fecha: ${entry.occurredAt}`,
    `Pantalla: ${entry.screenName}`,
    `Severidad: ${entry.severity.toUpperCase()}`,
    `Plataforma: ${entry.platform} (v${entry.appVersion ?? "?"})`,
    `Usuario: ${entry.userEmail ?? entry.userId}`,
    `Estado: ${entry.resolved ? "Resuelto" : "Abierto"}`,
    `Mensaje: ${entry.errorMessage}`,
    entry.metadata ? `Metadata: ${entry.metadata}` : null,
    entry.errorStack ? `\nStack:\n${entry.errorStack}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function copyOrShareErrorReport(
  entry: AppErrorLogEntry,
): Promise<"copied" | "shared"> {
  const text = formatErrorReportText(entry);
  if (
    Platform.OS === "web" &&
    typeof navigator !== "undefined" &&
    navigator.clipboard
  ) {
    await navigator.clipboard.writeText(text);
    return "copied";
  }
  await Share.share({ message: text, title: `Error en ${entry.screenName}` });
  return "shared";
}

export async function exportErrorLogsJson(
  logs: AppErrorLogEntry[],
): Promise<void> {
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      count: logs.length,
      logs,
    },
    null,
    2,
  );
  const filename = `unpo-errores-${new Date().toISOString().slice(0, 10)}.json`;

  if (Platform.OS === "web" && typeof document !== "undefined") {
    const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  const file = new File(Paths.cache, filename);
  file.write(payload);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    dialogTitle: "Exportar registro de errores",
  });
}

export const errorLogsService = {
  log: logAppError,
  checkAccess: async (): Promise<{ success: boolean; data: { isAdmin: boolean } }> => {
    return api.get("/error-logs/access");
  },
  listAdmin: async (
    filters: ErrorLogsFilterParams = {},
  ): Promise<{ success: boolean; data: AdminErrorLogsResponse }> => {
    const params = new URLSearchParams();
    if (filters.severity && filters.severity !== "all") {
      params.set("severity", filters.severity);
    }
    if (filters.platform && filters.platform !== "all") {
      params.set("platform", filters.platform);
    }
    if (filters.status && filters.status !== "all") {
      params.set("status", filters.status);
    }
    if (filters.screen && filters.screen !== "all") {
      params.set("screen", filters.screen);
    }
    if (filters.q?.trim()) {
      params.set("q", filters.q.trim());
    }
    if (filters.limit) {
      params.set("limit", String(filters.limit));
    }
    const qs = params.toString();
    return api.get(`/error-logs${qs ? `?${qs}` : ""}`);
  },
  setResolved: async (
    id: string,
    resolved: boolean,
  ): Promise<{ success: boolean; data: { id: string; resolved: boolean } }> => {
    return api.patch(`/error-logs/${id}`, { resolved });
  },
  remove: async (id: string): Promise<{ success: boolean }> => {
    return api.delete(`/error-logs/${id}`);
  },
  bulkClear: async (scope: "resolved" | "all"): Promise<{ success: boolean }> => {
    return api.delete(`/error-logs?scope=${scope}`);
  },
};
