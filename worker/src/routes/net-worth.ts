import { error, success } from "../lib/response";
import {
  sanitizeText,
  sanitizeIdentifier,
  sanitizeCurrency,
  sanitizeDate,
  resolveCentsAndAmount,
  parseSafeJsonBody,
} from "../lib/sanitize";
import type { Env, AuthenticatedUser } from "../types";

const VALID_KINDS = ["asset", "liability", "investment"] as const;

function toCamelCaseNetWorthItem(row: any) {
  if (!row) return null;
  const currentValueCents = Math.round(Number(row.current_value_cents ?? 0));
  const avgCostCents =
    row.avg_cost_cents != null ? Math.round(Number(row.avg_cost_cents)) : null;
  return {
    id: row.id,
    userId: row.user_id,
    kind: row.kind,
    name: row.name,
    category: row.category || "other",
    ticker: row.ticker ?? null,
    quantity: row.quantity != null ? Number(row.quantity) : null,
    avgCost: avgCostCents != null ? avgCostCents / 100 : null,
    avgCostCents,
    currentValue: currentValueCents / 100,
    currentValueCents,
    currency: row.currency || "ARS",
    notes: row.notes ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toCamelCaseSnapshot(row: any) {
  if (!row) return null;
  const totalAssetsCents = Math.round(Number(row.total_assets_cents ?? 0));
  const totalLiabilitiesCents = Math.round(
    Number(row.total_liabilities_cents ?? 0),
  );
  const netWorthCents = Math.round(Number(row.net_worth_cents ?? 0));
  return {
    id: row.id,
    snapshotDate: row.snapshot_date,
    baseCurrency: row.base_currency || "ARS",
    totalAssets: totalAssetsCents / 100,
    totalAssetsCents,
    totalLiabilities: totalLiabilitiesCents / 100,
    totalLiabilitiesCents,
    netWorth: netWorthCents / 100,
    netWorthCents,
    usdRate: row.usd_rate != null ? Number(row.usd_rate) : null,
    eurRate: row.eur_rate != null ? Number(row.eur_rate) : null,
    createdAt: row.created_at,
  };
}

export async function handleNetWorth(
  request: Request,
  env: Env,
  url: URL,
  user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const { userId } = user;

  // ── GET /net-worth/items ─────────────────────────────────────────────────
  if (path === "/net-worth/items" && method === "GET") {
    const rows = (
      await env.DB.prepare(
        `SELECT * FROM net_worth_items
         WHERE user_id = ?
         ORDER BY kind ASC, current_value_cents DESC, created_at DESC`,
      )
        .bind(userId)
        .all()
    ).results as any[];
    return success(rows.map(toCamelCaseNetWorthItem));
  }

  // ── POST /net-worth/items ────────────────────────────────────────────────
  if (path === "/net-worth/items" && method === "POST") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const kind = VALID_KINDS.includes(body.kind) ? body.kind : "asset";
    const name = sanitizeText(body.name, 80);
    if (!name) return error("El nombre es obligatorio", 400);

    const resolvedValue = resolveCentsAndAmount(
      body.currentValue,
      body.currentValueCents,
      true,
      false,
    );
    if (!resolvedValue) return error("El valor actual es inválido", 400);

    const resolvedAvgCost =
      body.avgCost != null || body.avgCostCents != null
        ? resolveCentsAndAmount(body.avgCost, body.avgCostCents, true, false)
        : null;

    const quantity =
      body.quantity != null && Number.isFinite(Number(body.quantity))
        ? Math.max(0, Number(body.quantity))
        : null;
    const ticker = body.ticker
      ? sanitizeText(String(body.ticker).toUpperCase(), 20) || null
      : null;
    const category = sanitizeText(body.category || "other", 40) || "other";
    const currency = sanitizeCurrency(body.currency || "ARS");
    const notes =
      body.notes != null ? sanitizeText(body.notes, 300) || null : null;
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);

    await env.DB.prepare(
      `INSERT INTO net_worth_items (
         id, user_id, kind, name, category, ticker, quantity,
         avg_cost_cents, current_value_cents, currency, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        userId,
        kind,
        name,
        category,
        ticker,
        quantity,
        resolvedAvgCost ? resolvedAvgCost.cents : null,
        resolvedValue.cents,
        currency,
        notes,
      )
      .run();

    const created = await env.DB.prepare(
      "SELECT * FROM net_worth_items WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .first();
    return success(toCamelCaseNetWorthItem(created), 201);
  }

  // ── PATCH /net-worth/items/:id ───────────────────────────────────────────
  if (path.startsWith("/net-worth/items/") && method === "PATCH") {
    const id = sanitizeIdentifier(path.split("/")[3]);
    const existing = await env.DB.prepare(
      "SELECT id FROM net_worth_items WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .first();
    if (!existing) return error("Elemento patrimonial no encontrado", 404);

    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const fields: string[] = [];
    const values: any[] = [];

    if (body.name !== undefined) {
      const cleanName = sanitizeText(body.name, 80);
      if (!cleanName) return error("Nombre inválido", 400);
      fields.push("name = ?");
      values.push(cleanName);
    }
    if (body.kind !== undefined && VALID_KINDS.includes(body.kind)) {
      fields.push("kind = ?");
      values.push(body.kind);
    }
    if (body.category !== undefined) {
      fields.push("category = ?");
      values.push(sanitizeText(body.category, 40) || "other");
    }
    if (body.ticker !== undefined) {
      fields.push("ticker = ?");
      values.push(
        body.ticker
          ? sanitizeText(String(body.ticker).toUpperCase(), 20) || null
          : null,
      );
    }
    if (body.quantity !== undefined) {
      fields.push("quantity = ?");
      values.push(
        body.quantity != null && Number.isFinite(Number(body.quantity))
          ? Math.max(0, Number(body.quantity))
          : null,
      );
    }
    if (body.avgCost !== undefined || body.avgCostCents !== undefined) {
      if (body.avgCost === null && body.avgCostCents == null) {
        fields.push("avg_cost_cents = ?");
        values.push(null);
      } else {
        const resolved = resolveCentsAndAmount(
          body.avgCost,
          body.avgCostCents,
          true,
          false,
        );
        if (!resolved) return error("Costo promedio inválido", 400);
        fields.push("avg_cost_cents = ?");
        values.push(resolved.cents);
      }
    }
    if (
      body.currentValue !== undefined ||
      body.currentValueCents !== undefined
    ) {
      const resolved = resolveCentsAndAmount(
        body.currentValue,
        body.currentValueCents,
        true,
        false,
      );
      if (!resolved) return error("Valor actual inválido", 400);
      fields.push("current_value_cents = ?");
      values.push(resolved.cents);
    }
    if (body.currency !== undefined) {
      fields.push("currency = ?");
      values.push(sanitizeCurrency(body.currency));
    }
    if (body.notes !== undefined) {
      fields.push("notes = ?");
      values.push(
        body.notes != null ? sanitizeText(body.notes, 300) || null : null,
      );
    }

    if (fields.length > 0) {
      fields.push("updated_at = datetime('now')");
      values.push(id, userId);
      await env.DB.prepare(
        `UPDATE net_worth_items SET ${fields.join(", ")} WHERE id = ? AND user_id = ?`,
      )
        .bind(...values)
        .run();
    }

    const updated = await env.DB.prepare(
      "SELECT * FROM net_worth_items WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .first();
    return success(toCamelCaseNetWorthItem(updated));
  }

  // ── DELETE /net-worth/items/:id ──────────────────────────────────────────
  if (path.startsWith("/net-worth/items/") && method === "DELETE") {
    const id = sanitizeIdentifier(path.split("/")[3]);
    await env.DB.prepare(
      "DELETE FROM net_worth_items WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .run();
    return success(null);
  }

  // ── GET /net-worth/snapshots?baseCurrency=ARS ────────────────────────────
  if (path === "/net-worth/snapshots" && method === "GET") {
    const baseCurrency = sanitizeCurrency(
      url.searchParams.get("baseCurrency") || "ARS",
    );
    const rows = (
      await env.DB.prepare(
        `SELECT * FROM net_worth_snapshots
         WHERE user_id = ? AND base_currency = ?
         ORDER BY snapshot_date ASC
         LIMIT 60`,
      )
        .bind(userId, baseCurrency)
        .all()
    ).results as any[];
    return success(rows.map(toCamelCaseSnapshot));
  }

  // ── POST /net-worth/snapshots (Upsert diario para historial) ─────────────
  if (path === "/net-worth/snapshots" && method === "POST") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const baseCurrency = sanitizeCurrency(body.baseCurrency || "ARS");
    const snapshotDate = sanitizeDate(body.snapshotDate);
    const assetsRes = resolveCentsAndAmount(
      body.totalAssets ?? 0,
      body.totalAssetsCents,
      true,
      true,
    );
    const liabRes = resolveCentsAndAmount(
      body.totalLiabilities ?? 0,
      body.totalLiabilitiesCents,
      true,
      false,
    );
    const nwRes = resolveCentsAndAmount(
      body.netWorth ?? 0,
      body.netWorthCents,
      true,
      true,
    );
    if (!assetsRes || !liabRes || !nwRes) {
      return error("Importes de snapshot inválidos", 400);
    }

    const usdRate =
      body.usdRate != null && Number.isFinite(Number(body.usdRate))
        ? Number(body.usdRate)
        : null;
    const eurRate =
      body.eurRate != null && Number.isFinite(Number(body.eurRate))
        ? Number(body.eurRate)
        : null;

    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    await env.DB.prepare(
      `INSERT INTO net_worth_snapshots (
         id, user_id, snapshot_date, base_currency,
         total_assets_cents, total_liabilities_cents, net_worth_cents,
         usd_rate, eur_rate
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, snapshot_date, base_currency) DO UPDATE SET
         total_assets_cents = excluded.total_assets_cents,
         total_liabilities_cents = excluded.total_liabilities_cents,
         net_worth_cents = excluded.net_worth_cents,
         usd_rate = excluded.usd_rate,
         eur_rate = excluded.eur_rate`,
    )
      .bind(
        id,
        userId,
        snapshotDate,
        baseCurrency,
        assetsRes.cents,
        liabRes.cents,
        nwRes.cents,
        usdRate,
        eurRate,
      )
      .run();

    const saved = await env.DB.prepare(
      "SELECT * FROM net_worth_snapshots WHERE user_id = ? AND snapshot_date = ? AND base_currency = ?",
    )
      .bind(userId, snapshotDate, baseCurrency)
      .first();
    return success(toCamelCaseSnapshot(saved), 201);
  }

  return error("Ruta de patrimonio no encontrada", 404);
}
