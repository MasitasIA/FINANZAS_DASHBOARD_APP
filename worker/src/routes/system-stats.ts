import { error, success } from "../lib/response";
import type { Env, AuthenticatedUser } from "../types";

export async function handleSystemStats(
  request: Request,
  env: Env,
  url: URL,
  _user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;

  if (path === "/stats" && method === "GET") {
    const statsRows = await env.DB.prepare(
      `SELECT
        (SELECT COUNT(DISTINCT user_id) FROM (
          SELECT user_id FROM accounts WHERE user_id NOT IN ('system', 'legacy') AND id != 'direct-goal'
          UNION
          SELECT user_id FROM transactions WHERE user_id NOT IN ('system', 'legacy')
          UNION
          SELECT user_id FROM savings_goals WHERE user_id NOT IN ('system', 'legacy')
        )) AS active_users,
        (SELECT COUNT(*) FROM accounts WHERE user_id NOT IN ('system', 'legacy') AND id != 'direct-goal') AS total_accounts,
        (SELECT COUNT(*) FROM transactions WHERE user_id NOT IN ('system', 'legacy')) AS total_transactions,
        (SELECT COUNT(*) FROM savings_goals WHERE user_id NOT IN ('system', 'legacy')) AS total_goals`,
    ).all();

    const row: any = statsRows.results?.[0] || {};
    const activeUsers = Math.max(1, Number(row.active_users || 1));
    const totalAccounts = Number(row.total_accounts || 0);
    const totalTransactions = Number(row.total_transactions || 0);
    const totalGoals = Number(row.total_goals || 0);
    const dbSizeBytes =
      Number(statsRows.meta?.size_after) ||
      (totalAccounts + totalTransactions + totalGoals) * 512 + 32768;

    // Hora actual del servidor en GMT-3 (America/Argentina/Buenos_Aires, sin DST)
    const nowMs = Date.now();
    const baDate = new Date(nowMs - 3 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    const yyyy = baDate.getUTCFullYear();
    const mm = pad(baDate.getUTCMonth() + 1);
    const dd = pad(baDate.getUTCDate());
    const hh = pad(baDate.getUTCHours());
    const min = pad(baDate.getUTCMinutes());
    const ss = pad(baDate.getUTCSeconds());
    const serverTime = `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}-03:00`;
    const serverTimeFormatted = `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;

    return success({
      activeUsers,
      totalAccounts,
      totalTransactions,
      totalGoals,
      dbSizeBytes,
      dbQuotaBytes: 5 * 1024 * 1024 * 1024, // 5 GB límite gratuito Cloudflare D1
      serverTime,
      serverTimeFormatted,
      serverTimezone: "GMT-3 (Buenos Aires)",
    });
  }

  return error("Ruta no encontrada", 404);
}

