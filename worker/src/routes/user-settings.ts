import { error, success } from "../lib/response";
import {
  sanitizeText,
  sanitizeColor,
  sanitizeCurrency,
  sanitizeAmount,
  sanitizeTime,
  sanitizeTheme,
  sanitizeAccentTheme,
  parseSafeJsonBody,
  type ValidAccentTheme,
} from "../lib/sanitize";
import type { Env, AuthenticatedUser } from "../types";

export interface SanitizedSimulatorPayload {
  currency: "ARS" | "USD" | "EUR";
  dollarType: "oficial" | "bolsa" | "blue";
  customUsdRate: number | null;
  customEurRate: number | null;
  incomes: {
    id: string;
    sourceId?: string;
    name: string;
    amount: number;
    currency: "ARS" | "USD" | "EUR";
    enabled: boolean;
    color: string;
  }[];
  expenses: {
    id: string;
    sourceId?: string;
    name: string;
    amount: number;
    currency: "ARS" | "USD" | "EUR";
    enabled: boolean;
    tag?: "fixed" | "variable" | "savings";
    color: string;
  }[];
  updatedAt?: string;
}

export function parseStoredSimulatorData(
  raw: unknown,
): SanitizedSimulatorPayload | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return sanitizeSimulatorData(parsed);
  } catch {
    return null;
  }
}

export function sanitizeSimulatorData(
  input: any,
): SanitizedSimulatorPayload | null {
  if (!input || typeof input !== "object") return null;
  if (!Array.isArray(input.incomes) || !Array.isArray(input.expenses)) {
    return null;
  }

  const currency = sanitizeCurrency(input.currency);
  const validDollarTypes = ["oficial", "bolsa", "blue"] as const;
  const dollarType: "oficial" | "bolsa" | "blue" = validDollarTypes.includes(
    input.dollarType,
  )
    ? input.dollarType
    : "oficial";

  const customUsdRate =
    input.customUsdRate != null
      ? sanitizeAmount(input.customUsdRate, false, false)
      : null;
  const customEurRate =
    input.customEurRate != null
      ? sanitizeAmount(input.customEurRate, false, false)
      : null;

  const sanitizeItems = (
    list: any[],
    kind: "income" | "expense",
  ) => {
    const validTags = ["fixed", "variable", "savings"] as const;
    return list.slice(0, 120).map((item, idx) => {
      const id =
        sanitizeText(item?.id, 64) ||
        `sim-${kind === "income" ? "inc" : "exp"}-${idx}`;
      const rawSource = item?.sourceId ? sanitizeText(item.sourceId, 64) : "";
      const name =
        sanitizeText(item?.name, 80) ||
        (kind === "income" ? "Ingreso simulado" : "Gasto simulado");
      const amount = sanitizeAmount(item?.amount, true, false) ?? 0;
      const itemCurr = sanitizeCurrency(item?.currency || currency);
      const enabled = item?.enabled !== false;
      const color = sanitizeColor(
        item?.color,
        kind === "income" ? "#17b26a" : "#e23d28",
      );
      const tag =
        kind === "expense" && validTags.includes(item?.tag)
          ? (item.tag as "fixed" | "variable" | "savings")
          : kind === "expense"
            ? "variable"
            : undefined;

      return {
        id,
        ...(rawSource ? { sourceId: rawSource } : {}),
        name,
        amount,
        currency: itemCurr,
        enabled,
        ...(tag ? { tag } : {}),
        color,
      };
    });
  };

  return {
    currency,
    dollarType,
    customUsdRate,
    customEurRate,
    incomes: sanitizeItems(input.incomes, "income"),
    expenses: sanitizeItems(input.expenses, "expense"),
    updatedAt: new Date().toISOString(),
  };
}

export async function handleUserSettings(
  request: Request,
  env: Env,
  url: URL,
  user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const { userId } = user;

  if (path === "/user-settings" && method === "GET") {
    const row = await env.DB.prepare(
      "SELECT * FROM user_settings WHERE user_id = ?",
    )
      .bind(userId)
      .first();

    return success({
      userId,
      reminderTime: row ? String(row.reminder_time || "09:00") : "09:00",
      theme: sanitizeTheme(row?.theme) ?? "light",
      accentTheme: sanitizeAccentTheme(row?.accent_theme) ?? "crimson",
      baseCurrency: sanitizeCurrency(row?.base_currency || "ARS"),
      simulatorData: parseStoredSimulatorData(row?.simulator_data),
      updatedAt: row
        ? String(row.updated_at)
        : new Date().toISOString(),
    });
  }

  if (
    path === "/user-settings" &&
    (method === "PUT" || method === "PATCH" || method === "POST")
  ) {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;

    const hasReminder = parsed.data?.reminderTime !== undefined;
    const hasTheme = parsed.data?.theme !== undefined;
    const hasAccent = parsed.data?.accentTheme !== undefined;
    const hasBaseCurrency = parsed.data?.baseCurrency !== undefined;
    const hasSimulator = parsed.data?.simulatorData !== undefined;
    if (
      !hasReminder &&
      !hasTheme &&
      !hasAccent &&
      !hasBaseCurrency &&
      !hasSimulator
    ) {
      return error(
        "Debes enviar reminderTime, theme, accentTheme, baseCurrency y/o simulatorData",
        400,
      );
    }

    let reminderTime: string | null = null;
    if (hasReminder) {
      reminderTime = sanitizeTime(parsed.data?.reminderTime, "");
      if (!reminderTime) {
        return error(
          "Formato de hora inválido. Usa el formato 24h HH:mm (ej. 09:00 o 20:30)",
          400,
        );
      }
    }

    let theme: "light" | "dark" | null = null;
    if (hasTheme) {
      theme = sanitizeTheme(parsed.data?.theme);
      if (!theme) {
        return error('Tema inválido. Usa "light" o "dark"', 400);
      }
    }

    let accentTheme: ValidAccentTheme | null = null;
    if (hasAccent) {
      accentTheme = sanitizeAccentTheme(parsed.data?.accentTheme);
      if (!accentTheme) {
        return error(
          'Color de tema inválido. Usa "crimson", "ocean", "emerald", "violet", "amber" o "rose"',
          400,
        );
      }
    }

    let simulatorDataJson: string | null = null;
    if (hasSimulator) {
      const cleanSim = sanitizeSimulatorData(parsed.data?.simulatorData);
      if (!cleanSim) {
        return error("Formato de datos del simulador inválido", 400);
      }
      simulatorDataJson = JSON.stringify(cleanSim);
    }

    const baseCurrency = hasBaseCurrency
      ? sanitizeCurrency(parsed.data?.baseCurrency)
      : null;

    // Los campos no enviados (null) conservan su valor actual / por defecto
    await env.DB.prepare(
      `INSERT INTO user_settings (user_id, reminder_time, theme, accent_theme, base_currency, simulator_data, updated_at)
       VALUES (?, COALESCE(?, '09:00'), COALESCE(?, 'light'), COALESCE(?, 'crimson'), COALESCE(?, 'ARS'), ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         reminder_time  = COALESCE(?, user_settings.reminder_time),
         theme          = COALESCE(?, user_settings.theme),
         accent_theme   = COALESCE(?, user_settings.accent_theme),
         base_currency  = COALESCE(?, user_settings.base_currency),
         simulator_data = COALESCE(?, user_settings.simulator_data),
         updated_at     = datetime('now')`,
    )
      .bind(
        userId,
        reminderTime,
        theme,
        accentTheme,
        baseCurrency,
        simulatorDataJson,
        reminderTime,
        theme,
        accentTheme,
        baseCurrency,
        simulatorDataJson,
      )
      .run();

    const updated = await env.DB.prepare(
      "SELECT * FROM user_settings WHERE user_id = ?",
    )
      .bind(userId)
      .first();

    return success({
      userId,
      reminderTime: updated
        ? String(updated.reminder_time || "09:00")
        : (reminderTime ?? "09:00"),
      theme: sanitizeTheme(updated?.theme) ?? theme ?? "light",
      accentTheme:
        sanitizeAccentTheme(updated?.accent_theme) ?? accentTheme ?? "crimson",
      baseCurrency: sanitizeCurrency(
        updated?.base_currency ?? baseCurrency ?? "ARS",
      ),
      simulatorData: parseStoredSimulatorData(updated?.simulator_data),
      updatedAt: updated
        ? String(updated.updated_at)
        : new Date().toISOString(),
    });
  }

  return error("Método no permitido", 405);
}
