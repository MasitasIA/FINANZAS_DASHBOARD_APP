import { error, success } from "../lib/response";
import {
  sanitizeIdentifier,
  sanitizeCurrency,
  sanitizeAmount,
  parseSafeJsonBody,
} from "../lib/sanitize";
import { toCamelCaseBudget } from "../lib/formatters";
import type { Env, AuthenticatedUser } from "../types";

export async function handleBudgets(
  request: Request,
  env: Env,
  url: URL,
  user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const { userId } = user;

  // GET /budgets?currency=ARS&year=2026&month=11
  if (path === "/budgets" && method === "GET") {
    const rawCurr = url.searchParams.get("currency");
    const currencyFilter = rawCurr ? sanitizeCurrency(rawCurr) : null;
    const now = new Date();
    const year =
      parseInt(url.searchParams.get("year") || String(now.getFullYear()), 10) ||
      now.getFullYear();
    const month =
      parseInt(
        url.searchParams.get("month") || String(now.getMonth() + 1),
        10,
      ) || now.getMonth() + 1;

    const mPrefix = `${year}-${String(month).padStart(2, "0")}`;
    const startDate = `${mPrefix}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const endDate = `${mPrefix}-${String(lastDay).padStart(2, "0")}`;

    // Período del mes inmediatamente anterior para comparativa histórica (MoM)
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevPrefix = `${prevYear}-${String(prevMonth).padStart(2, "0")}`;
    const prevStartDate = `${prevPrefix}-01`;
    const prevLastDay = new Date(prevYear, prevMonth, 0).getDate();
    const prevEndDate = `${prevPrefix}-${String(prevLastDay).padStart(2, "0")}`;

    // Período de los 3 meses previos para promedio histórico y recomendaciones inteligentes
    const histStartObj = new Date(Date.UTC(year, month - 4, 1));
    const histStartDate = histStartObj.toISOString().slice(0, 10);

    // Rango semanal actual (lunes a domingo) y semana anterior para presupuestos semanales
    const dayOfWeek = (now.getUTCDay() + 6) % 7; // 0 = lunes
    const weekStartObj = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - dayOfWeek),
    );
    const weekEndObj = new Date(weekStartObj.getTime() + 6 * 86400000);
    const prevWeekStartObj = new Date(weekStartObj.getTime() - 7 * 86400000);
    const prevWeekEndObj = new Date(weekStartObj.getTime() - 1 * 86400000);
    const weekStart = weekStartObj.toISOString().slice(0, 10);
    const weekEnd = weekEndObj.toISOString().slice(0, 10);
    const prevWeekStart = prevWeekStartObj.toISOString().slice(0, 10);
    const prevWeekEnd = prevWeekEndObj.toISOString().slice(0, 10);

    let query = `
      SELECT b.*,
             c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
             COALESCE((
               SELECT SUM(t.amount_cents)
               FROM transactions t
               WHERE t.category_id = b.category_id
                 AND t.type = 'expense'
                 AND t.currency = b.currency
                 AND (t.user_id = ? OR EXISTS (
                   SELECT 1 FROM shared_members sm
                   WHERE sm.resource_type = 'account' AND sm.resource_id = t.account_id AND sm.user_id = ?
                 ))
                 AND (
                   (COALESCE(b.period, 'monthly') = 'weekly' AND t.date BETWEEN ? AND ?)
                   OR (COALESCE(b.period, 'monthly') != 'weekly' AND t.date BETWEEN ? AND ?)
                 )
             ), 0) AS spent_amount_cents,
             COALESCE((
               SELECT SUM(t.amount_cents)
               FROM transactions t
               WHERE t.category_id = b.category_id
                 AND t.type = 'expense'
                 AND t.currency = b.currency
                 AND (t.user_id = ? OR EXISTS (
                   SELECT 1 FROM shared_members sm
                   WHERE sm.resource_type = 'account' AND sm.resource_id = t.account_id AND sm.user_id = ?
                 ))
                 AND (
                   (COALESCE(b.period, 'monthly') = 'weekly' AND t.date BETWEEN ? AND ?)
                   OR (COALESCE(b.period, 'monthly') != 'weekly' AND t.date BETWEEN ? AND ?)
                 )
             ), 0) AS prev_spent_amount_cents,
             COALESCE((
               SELECT SUM(t.amount_cents)
               FROM transactions t
               WHERE t.category_id = b.category_id
                 AND t.type = 'expense'
                 AND t.currency = b.currency
                 AND (t.user_id = ? OR EXISTS (
                   SELECT 1 FROM shared_members sm
                   WHERE sm.resource_type = 'account' AND sm.resource_id = t.account_id AND sm.user_id = ?
                 ))
                 AND t.date BETWEEN ? AND ?
             ), 0) AS hist_3m_total_cents
      FROM budgets b
      JOIN categories c ON b.category_id = c.id
      WHERE b.user_id = ?
    `;

    const bindParams: any[] = [
      userId,
      userId,
      weekStart,
      weekEnd,
      startDate,
      endDate,
      userId,
      userId,
      prevWeekStart,
      prevWeekEnd,
      prevStartDate,
      prevEndDate,
      userId,
      userId,
      histStartDate,
      prevEndDate,
      userId,
    ];

    if (currencyFilter) {
      query += " AND b.currency = ?";
      bindParams.push(currencyFilter);
    }

    query += " ORDER BY b.amount_cents DESC";

    const rows = (await env.DB.prepare(query).bind(...bindParams).all())
      .results;

    return success(rows.map(toCamelCaseBudget));
  }

  // PUT /budgets (Crear o actualizar presupuesto de categoría)
  if (path === "/budgets" && method === "PUT") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const categoryId = sanitizeIdentifier(body.categoryId);
    if (!categoryId || categoryId === "cat-balance-adjustment") {
      return error("La categoría es inválida o es de uso interno del sistema", 400);
    }

    const category = await env.DB.prepare(
      "SELECT id FROM categories WHERE id = ? AND (user_id IS NULL OR user_id = ?)",
    )
      .bind(categoryId, userId)
      .first();
    if (!category) return error("Categoría no encontrada", 404);

    const amount = sanitizeAmount(body.amount, false, false);
    if (amount === null || amount <= 0) {
      return error("El importe del presupuesto debe ser mayor a 0", 400);
    }

    const currency = sanitizeCurrency(body.currency || "ARS");
    const period = body.period === "weekly" ? "weekly" : "monthly";
    const amountCents = Math.round((amount + Number.EPSILON) * 100);
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);

    await env.DB.prepare(
      `INSERT INTO budgets (id, user_id, category_id, currency, period, amount_cents)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, category_id, currency) DO UPDATE SET
         period = excluded.period,
         amount_cents = excluded.amount_cents,
         updated_at = datetime('now')`,
    )
      .bind(id, userId, categoryId, currency, period, amountCents)
      .run();

    const saved = await env.DB.prepare(
      `SELECT b.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color
       FROM budgets b
       JOIN categories c ON b.category_id = c.id
       WHERE b.user_id = ? AND b.category_id = ? AND b.currency = ?`,
    )
      .bind(userId, categoryId, currency)
      .first();

    return success(toCamelCaseBudget(saved));
  }

  // DELETE /budgets/:id
  if (path.startsWith("/budgets/") && method === "DELETE") {
    const id = sanitizeIdentifier(path.split("/")[2]);
    await env.DB.prepare(
      "DELETE FROM budgets WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .run();
    return success(null);
  }

  return error("Ruta de presupuestos no encontrada", 404);
}
