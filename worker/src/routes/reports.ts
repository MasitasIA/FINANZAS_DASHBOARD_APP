import { error, success } from "../lib/response";
import { sanitizeCurrency } from "../lib/sanitize";
import type { Env, AuthenticatedUser } from "../types";

export async function handleReports(
  request: Request,
  env: Env,
  url: URL,
  user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const { userId } = user;

  if (path === "/reports/monthly" && method === "GET") {
    const rawYear = parseInt(
      url.searchParams.get("year") || String(new Date().getFullYear()),
      10,
    );
    const rawMonth = parseInt(
      url.searchParams.get("month") || String(new Date().getMonth() + 1),
      10,
    );
    const year = Math.min(2100, Math.max(2000, rawYear || new Date().getFullYear()));
    const month = Math.min(12, Math.max(1, rawMonth || new Date().getMonth() + 1));
    const currency = sanitizeCurrency(url.searchParams.get("currency") || "ARS");
    const monthStr = String(month).padStart(2, "0");
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const startDate = `${year}-${monthStr}-01`;
    const endDate = `${year}-${monthStr}-${String(lastDay).padStart(2, "0")}`;

    // Incluye transacciones propias y de cuentas compartidas en la moneda solicitada (rango indexable)
    const txRows = await env.DB.prepare(
      `SELECT t.*,
              COALESCE(t.category_name_snapshot, c.name) as cat_name,
              COALESCE(t.category_color_snapshot, c.color) as cat_color,
              COALESCE(t.category_icon_snapshot, c.icon) as cat_icon
       FROM transactions t
       LEFT JOIN categories c ON t.category_id = c.id
       WHERE (t.user_id = ? OR EXISTS (
         SELECT 1 FROM shared_members sm
         WHERE sm.resource_type = 'account' AND sm.resource_id = t.account_id AND sm.user_id = ?
       ))
         AND t.currency = ?
         AND t.date >= ? AND t.date <= ?
         AND (t.category_id != 'cat-savings' OR t.category_id IS NULL)
         AND (t.goal_id IS NULL OR (t.type = 'income' AND t.category_id != 'cat-savings'))`,
    )
      .bind(userId, userId, currency, startDate, endDate)
      .all();

    const txs = (txRows.results || []) as any[];
    let totalIncomeCents = 0;
    let totalExpensesCents = 0;
    const expMap = new Map<string, any>();
    const incMap = new Map<string, any>();

    for (const tx of txs) {
      if (tx.category_id === "cat-savings") continue;
      if (tx.goal_id && tx.type !== "income") continue;

      const txCents =
        tx.amount_cents != null
          ? Math.round(Number(tx.amount_cents))
          : Math.round(Number(tx.amount || 0) * 100);

      if (tx.type === "income") {
        totalIncomeCents += txCents;
        const catKey = tx.category_name_snapshot
          ? `snap:${tx.category_name_snapshot}`
          : tx.category_id || "cat-income-other";
        const current = incMap.get(catKey) || {
          categoryId: tx.category_id || "cat-income-other",
          categoryName: tx.cat_name || "Otros ingresos",
          categoryIcon: tx.cat_icon || "cash",
          categoryColor: tx.cat_color || "#17b26a",
          totalCents: 0,
          transactionCount: 0,
        };
        current.totalCents += txCents;
        current.transactionCount += 1;
        incMap.set(catKey, current);
      } else if (tx.type === "expense") {
        totalExpensesCents += txCents;
        const catKey = tx.category_name_snapshot
          ? `snap:${tx.category_name_snapshot}`
          : tx.category_id || "cat-expense-other";
        const current = expMap.get(catKey) || {
          categoryId: tx.category_id || "cat-expense-other",
          categoryName: tx.cat_name || "Otros gastos",
          categoryIcon: tx.cat_icon || "tag",
          categoryColor: tx.cat_color || "#68615e",
          totalCents: 0,
          transactionCount: 0,
        };
        current.totalCents += txCents;
        current.transactionCount += 1;
        expMap.set(catKey, current);
      }
    }

    const totalIncome = totalIncomeCents / 100;
    const totalExpenses = totalExpensesCents / 100;

    const byExpenseCategory = Array.from(expMap.values()).map((c) => ({
      categoryId: c.categoryId,
      categoryName: c.categoryName,
      categoryIcon: c.categoryIcon,
      categoryColor: c.categoryColor,
      total: c.totalCents / 100,
      transactionCount: c.transactionCount,
      percentage:
        totalExpensesCents > 0 ? (c.totalCents / totalExpensesCents) * 100 : 0,
    }));
    byExpenseCategory.sort((a, b) => b.total - a.total);

    const byIncomeCategory = Array.from(incMap.values()).map((c) => ({
      categoryId: c.categoryId,
      categoryName: c.categoryName,
      categoryIcon: c.categoryIcon,
      categoryColor: c.categoryColor,
      total: c.totalCents / 100,
      transactionCount: c.transactionCount,
      percentage:
        totalIncomeCents > 0 ? (c.totalCents / totalIncomeCents) * 100 : 0,
    }));
    byIncomeCategory.sort((a, b) => b.total - a.total);

    return success({
      month,
      year,
      totalIncome,
      totalExpenses,
      netBalance: (totalIncomeCents - totalExpensesCents) / 100,
      byCategory: byExpenseCategory,
      byExpenseCategory,
      byIncomeCategory,
    });
  }

  if (path === "/reports/annual" && method === "GET") {
    const rawYear = parseInt(
      url.searchParams.get("year") || String(new Date().getFullYear()),
      10,
    );
    const year = Math.min(2100, Math.max(2000, rawYear || new Date().getFullYear()));
    const currency = sanitizeCurrency(url.searchParams.get("currency") || "ARS");
    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;

    // Incluye transacciones propias y de cuentas compartidas en la moneda solicitada (rango indexable)
    const txRows = await env.DB.prepare(
      `SELECT t.*,
              COALESCE(t.category_name_snapshot, c.name) as cat_name,
              COALESCE(t.category_color_snapshot, c.color) as cat_color,
              COALESCE(t.category_icon_snapshot, c.icon) as cat_icon
       FROM transactions t
       LEFT JOIN categories c ON t.category_id = c.id
       WHERE (t.user_id = ? OR EXISTS (
         SELECT 1 FROM shared_members sm
         WHERE sm.resource_type = 'account' AND sm.resource_id = t.account_id AND sm.user_id = ?
       ))
         AND t.currency = ?
         AND t.date >= ? AND t.date <= ?
         AND (t.category_id != 'cat-savings' OR t.category_id IS NULL)
         AND (t.goal_id IS NULL OR (t.type = 'income' AND t.category_id != 'cat-savings'))`,
    )
      .bind(userId, userId, currency, startDate, endDate)
      .all();

    const txs = (txRows.results || []) as any[];
    let totalIncomeCents = 0;
    let totalExpensesCents = 0;
    const expMap = new Map<string, any>();
    const incMap = new Map<string, any>();

    for (const tx of txs) {
      if (tx.category_id === "cat-savings") continue;
      if (tx.goal_id && tx.type !== "income") continue;

      const txCents =
        tx.amount_cents != null
          ? Math.round(Number(tx.amount_cents))
          : Math.round(Number(tx.amount || 0) * 100);

      if (tx.type === "income") {
        totalIncomeCents += txCents;
        const catKey = tx.category_name_snapshot
          ? `snap:${tx.category_name_snapshot}`
          : tx.category_id || "cat-income-other";
        const current = incMap.get(catKey) || {
          categoryId: tx.category_id || "cat-income-other",
          categoryName: tx.cat_name || "Otros ingresos",
          categoryIcon: tx.cat_icon || "cash",
          categoryColor: tx.cat_color || "#17b26a",
          totalCents: 0,
          transactionCount: 0,
        };
        current.totalCents += txCents;
        current.transactionCount += 1;
        incMap.set(catKey, current);
      } else if (tx.type === "expense") {
        totalExpensesCents += txCents;
        const catKey = tx.category_name_snapshot
          ? `snap:${tx.category_name_snapshot}`
          : tx.category_id || "cat-expense-other";
        const current = expMap.get(catKey) || {
          categoryId: tx.category_id || "cat-expense-other",
          categoryName: tx.cat_name || "Otros gastos",
          categoryIcon: tx.cat_icon || "tag",
          categoryColor: tx.cat_color || "#68615e",
          totalCents: 0,
          transactionCount: 0,
        };
        current.totalCents += txCents;
        current.transactionCount += 1;
        expMap.set(catKey, current);
      }
    }

    const totalIncome = totalIncomeCents / 100;
    const totalExpenses = totalExpensesCents / 100;

    const byExpenseCategory = Array.from(expMap.values()).map((c) => ({
      categoryId: c.categoryId,
      categoryName: c.categoryName,
      categoryIcon: c.categoryIcon,
      categoryColor: c.categoryColor,
      total: c.totalCents / 100,
      transactionCount: c.transactionCount,
      percentage:
        totalExpensesCents > 0 ? (c.totalCents / totalExpensesCents) * 100 : 0,
    }));
    byExpenseCategory.sort((a, b) => b.total - a.total);

    const byIncomeCategory = Array.from(incMap.values()).map((c) => ({
      categoryId: c.categoryId,
      categoryName: c.categoryName,
      categoryIcon: c.categoryIcon,
      categoryColor: c.categoryColor,
      total: c.totalCents / 100,
      transactionCount: c.transactionCount,
      percentage:
        totalIncomeCents > 0 ? (c.totalCents / totalIncomeCents) * 100 : 0,
    }));
    byIncomeCategory.sort((a, b) => b.total - a.total);

    const netBalance = (totalIncomeCents - totalExpensesCents) / 100;

    const MONTH_NAMES = [
      "Ene",
      "Feb",
      "Mar",
      "Abr",
      "May",
      "Jun",
      "Jul",
      "Ago",
      "Sep",
      "Oct",
      "Nov",
      "Dic",
    ];
    const monthlyBreakdown = MONTH_NAMES.map((name, idx) => {
      const m = idx + 1;
      const mPrefix = `${year}-${String(m).padStart(2, "0")}`;
      let incCents = 0;
      let expCents = 0;
      for (const tx of txs) {
        if (tx.category_id === "cat-savings") continue;
        if (tx.goal_id && tx.type !== "income") continue;
        if (tx.date && tx.date.startsWith(mPrefix)) {
          const txCents =
            tx.amount_cents != null
              ? Math.round(Number(tx.amount_cents))
              : Math.round(Number(tx.amount || 0) * 100);
          if (tx.type === "income") incCents += txCents;
          else if (tx.type === "expense") expCents += txCents;
        }
      }
      return {
        month: m,
        monthName: name,
        income: incCents / 100,
        expense: expCents / 100,
        net: (incCents - expCents) / 100,
      };
    });

    return success({
      year,
      totalIncome,
      totalExpenses,
      netBalance,
      byExpenseCategory,
      byIncomeCategory,
      monthlyBreakdown,
    });
  }

  return error("Ruta no encontrada", 404);
}

