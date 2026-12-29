import type { AuthenticatedUser, Env } from "../types";
import { isAdminUser } from "../lib/auth";
import { error, success } from "../lib/response";
import { parseSafeJsonBody, sanitizeText } from "../lib/sanitize";

const VALID_SEVERITIES = new Set(["error", "warning", "fatal"]);

function sanitizeIsoTimestamp(input: unknown): string {
  if (typeof input === "string" && input.trim()) {
    const ms = Date.parse(input.trim());
    if (Number.isFinite(ms)) {
      return new Date(ms).toISOString();
    }
  }
  return new Date().toISOString();
}

function mapErrorRow(row: any) {
  return {
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email ?? null,
    screenName: row.screen_name,
    errorMessage: row.error_message,
    errorStack: row.error_stack ?? null,
    severity: row.severity,
    platform: row.platform,
    appVersion: row.app_version ?? null,
    metadata: row.metadata ?? null,
    resolved: Boolean(row.resolved),
    resolvedAt: row.resolved_at ?? null,
    occurredAt: row.occurred_at,
    createdAt: row.created_at,
  };
}

function getDateKeyGMT3(isoOrMs: string | number): string {
  const ms = typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs);
  const safe = Number.isFinite(ms) ? ms : Date.now();
  const ba = new Date(safe - 3 * 60 * 60 * 1000);
  const y = ba.getUTCFullYear();
  const m = String(ba.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ba.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function handleErrorLogs(
  request: Request,
  env: Env,
  url: URL,
  authUser: AuthenticatedUser,
): Promise<Response> {
  const { userId, email } = authUser;
  const method = request.method;
  const path = url.pathname;
  const isAdmin = isAdminUser(authUser, env);

  // GET /error-logs/access — indica al cliente si el usuario autenticado es admin
  if (method === "GET" && path === "/error-logs/access") {
    return success({ isAdmin });
  }

  // POST /error-logs — cualquier usuario autenticado puede reportar un error de su app
  if (method === "POST" && path === "/error-logs") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) {
      return parsed.response;
    }
    const body = parsed.data;

    const screenName = sanitizeText(body.screenName ?? body.screen_name, 120);
    const errorMessage = sanitizeText(
      body.errorMessage ?? body.error_message,
      500,
    );

    if (!screenName || !errorMessage) {
      return error("screenName y errorMessage son obligatorios", 400);
    }

    const errorStack = sanitizeText(body.errorStack ?? body.error_stack, 2000);
    const rawSeverity =
      typeof body.severity === "string"
        ? body.severity.trim().toLowerCase()
        : "error";
    const severity = VALID_SEVERITIES.has(rawSeverity) ? rawSeverity : "error";
    const platform = sanitizeText(body.platform, 30) || "unknown";
    const appVersion =
      sanitizeText(body.appVersion ?? body.app_version, 30) || null;
    const occurredAt = sanitizeIsoTimestamp(
      body.occurredAt ?? body.occurred_at,
    );

    let metadata: string | null = null;
    if (body.metadata !== undefined && body.metadata !== null) {
      try {
        const serialized =
          typeof body.metadata === "string"
            ? body.metadata
            : JSON.stringify(body.metadata);
        metadata = sanitizeText(serialized, 1000) || null;
      } catch {
        metadata = null;
      }
    }

    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);

    await env.DB.prepare(
      `INSERT INTO app_error_logs
        (id, user_id, user_email, screen_name, error_message, error_stack, severity, platform, app_version, metadata, occurred_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        userId,
        email ?? null,
        screenName,
        errorMessage,
        errorStack || null,
        severity,
        platform,
        appVersion,
        metadata,
        occurredAt,
      )
      .run();

    return success({ id, screenName, occurredAt }, 201);
  }

  // ── A partir de aquí: endpoints exclusivos de administrador ──────────────────
  if (!isAdmin) {
    return error("Acceso restringido a administradores", 403);
  }

  // GET /error-logs — panel global de TODOS los usuarios con KPIs, tendencia y filtros
  if (method === "GET" && path === "/error-logs") {
    const limitParam = parseInt(url.searchParams.get("limit") || "150", 10);
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(limitParam, 1), 300)
      : 150;
    const severityFilter = url.searchParams.get("severity") || "all";
    const platformFilter = url.searchParams.get("platform") || "all";
    const statusFilter = url.searchParams.get("status") || "all";
    const screenFilter = url.searchParams.get("screen") || "all";
    const queryFilter = (url.searchParams.get("q") || "").trim().toLowerCase();

    const { results } = await env.DB.prepare(
      `SELECT id, user_id, user_email, screen_name, error_message, error_stack, severity, platform, app_version, metadata, resolved, resolved_at, occurred_at, created_at
       FROM app_error_logs
       ORDER BY occurred_at DESC
       LIMIT 500`,
    ).all();

    const allRows = (results || []).map(mapErrorRow);

    // Calcular KPIs globales y tendencia 7 días (GMT-3)
    const nowMs = Date.now();
    const todayKey = getDateKeyGMT3(nowMs);
    const dayKeys7: string[] = [];
    const dayCounts: Record<string, number> = {};
    for (let i = 6; i >= 0; i--) {
      const k = getDateKeyGMT3(nowMs - i * 86_400_000);
      dayKeys7.push(k);
      dayCounts[k] = 0;
    }

    let todayCount = 0;
    let last7DaysCount = 0;
    let unresolvedCount = 0;
    let fatalCount = 0;
    const screenCounts: Record<string, number> = {};
    const screensSet = new Set<string>();

    for (const row of allRows) {
      screensSet.add(row.screenName);
      if (!row.resolved) unresolvedCount++;
      if (row.severity === "fatal" && !row.resolved) fatalCount++;
      const dk = getDateKeyGMT3(row.occurredAt);
      if (dk === todayKey) todayCount++;
      if (dk in dayCounts) {
        dayCounts[dk]++;
        last7DaysCount++;
      }
      if (!row.resolved) {
        screenCounts[row.screenName] = (screenCounts[row.screenName] ?? 0) + 1;
      }
    }

    let topScreen: { name: string; count: number } | null = null;
    for (const [name, count] of Object.entries(screenCounts)) {
      if (!topScreen || count > topScreen.count) {
        topScreen = { name, count };
      }
    }

    const trend7Days = dayKeys7.map((dk) => {
      const parts = dk.split("-");
      return {
        date: dk,
        label: dk === todayKey ? "Hoy" : `${parts[2]}/${parts[1]}`,
        count: dayCounts[dk] ?? 0,
      };
    });

    // Aplicar filtros para el listado devuelto
    const filtered = allRows
      .filter((r: ReturnType<typeof mapErrorRow>) => {
        if (severityFilter !== "all" && r.severity !== severityFilter) {
          return false;
        }
        if (platformFilter !== "all" && r.platform !== platformFilter) {
          return false;
        }
        if (statusFilter === "open" && r.resolved) return false;
        if (statusFilter === "resolved" && !r.resolved) return false;
        if (screenFilter !== "all" && r.screenName !== screenFilter) {
          return false;
        }
        if (queryFilter) {
          const hay =
            `${r.screenName} ${r.errorMessage} ${r.userEmail ?? ""} ${r.userId} ${r.platform}`.toLowerCase();
          if (!hay.includes(queryFilter)) return false;
        }
        return true;
      })
      .slice(0, limit);

    return success({
      logs: filtered,
      summary: {
        total: allRows.length,
        unresolvedCount,
        todayCount,
        last7DaysCount,
        fatalCount,
        topScreen,
        trend7Days,
        screens: Array.from(screensSet).sort(),
      },
    });
  }

  // PATCH /error-logs/:id — marcar como resuelto o reabrir
  const idMatch = /^\/error-logs\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (method === "PATCH" && idMatch) {
    const id = idMatch[1];
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const resolved = Boolean(parsed.data?.resolved);
    const resolvedAt = resolved ? new Date().toISOString() : null;

    await env.DB.prepare(
      `UPDATE app_error_logs
       SET resolved = ?, resolved_at = ?
       WHERE id = ?`,
    )
      .bind(resolved ? 1 : 0, resolvedAt, id)
      .run();

    return success({ id, resolved, resolvedAt });
  }

  // DELETE /error-logs/:id — eliminar un error puntual
  if (method === "DELETE" && idMatch) {
    const id = idMatch[1];
    await env.DB.prepare("DELETE FROM app_error_logs WHERE id = ?")
      .bind(id)
      .run();
    return success({ id, deleted: true });
  }

  // DELETE /error-logs?scope=resolved|all — limpieza masiva
  if (method === "DELETE" && path === "/error-logs") {
    const scope = url.searchParams.get("scope") || "resolved";
    if (scope === "all") {
      await env.DB.prepare("DELETE FROM app_error_logs").run();
    } else {
      await env.DB.prepare("DELETE FROM app_error_logs WHERE resolved = 1").run();
    }
    return success({ scope, cleared: true });
  }

  return error("Método no permitido en /error-logs", 405);
}
