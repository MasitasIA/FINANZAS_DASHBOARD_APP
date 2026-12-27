import { json, error, success } from "../lib/response";
import {
  sanitizeText,
  sanitizeIdentifier,
  sanitizeColor,
  sanitizeIcon,
  sanitizeCurrency,
  sanitizeAmount,
  sanitizeDate,
  parseSafeJsonBody,
} from "../lib/sanitize";
import {
  verifyAccountOwnership,
  verifyAccountWriteAccess,
  verifyGoalOwnership,
  verifyGoalWriteAccess,
  logSharedAudit,
} from "../lib/rls";
import {
  toCamelCaseGoal,
  toCamelCaseTransaction,
  enrichResourcesWithShared,
} from "../lib/formatters";
import type { Env, AuthenticatedUser } from "../types";

export async function handleGoals(
  request: Request,
  env: Env,
  url: URL,
  user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const { userId, displayName: userDisplayName } = user;

  if (path === "/goals" && method === "GET") {
    const rows = await env.DB.prepare(
      `SELECT * FROM savings_goals g
       WHERE g.user_id = ?
          OR EXISTS (
            SELECT 1 FROM shared_members sm
            WHERE sm.resource_type = 'goal' AND sm.resource_id = g.id AND sm.user_id = ?
          )
       ORDER BY g.created_at ASC`,
    )
      .bind(userId, userId)
      .all();
    const data = await enrichResourcesWithShared(
      env.DB,
      "goal",
      (rows.results || []) as any[],
      userId,
      toCamelCaseGoal,
    );
    return json({
      data,
      total: data.length,
      page: 1,
      pageSize: data.length,
      hasNextPage: false,
    });
  }

  if (path === "/goals" && method === "POST") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const name = sanitizeText(body.name, 80);
    if (!name) return error("El nombre de la meta es obligatorio", 400);

    const targetAmount = sanitizeAmount(body.targetAmount, false, false);
    if (targetAmount === null) {
      return error("El monto objetivo debe ser mayor a 0", 400);
    }

    const currentAmount =
      sanitizeAmount(body.currentAmount ?? 0, true, false) ?? 0;
    const currency = sanitizeCurrency(body.currency);
    const deadline =
      body.deadline && /^\d{4}-\d{2}-\d{2}$/.test(String(body.deadline))
        ? String(body.deadline)
        : null;
    const icon = sanitizeIcon(body.icon, "piggy-bank");
    const color = sanitizeColor(body.color, "#e23d28");
    const validStatuses = ["active", "completed", "paused"];
    const status = validStatuses.includes(body.status) ? body.status : "active";

    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const targetAmountCents =
      body.targetAmountCents != null
        ? Math.round(Number(body.targetAmountCents))
        : Math.round(targetAmount * 100);
    const currentAmountCents =
      body.currentAmountCents != null
        ? Math.round(Number(body.currentAmountCents))
        : Math.round(currentAmount * 100);

    await env.DB.prepare(
      `INSERT INTO savings_goals (id, user_id, name, target_amount, target_amount_cents, current_amount, current_amount_cents, currency, deadline, icon, color, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        userId,
        name,
        targetAmount,
        targetAmountCents,
        currentAmount,
        currentAmountCents,
        currency,
        deadline,
        icon,
        color,
        status,
      )
      .run();

    const created = await env.DB.prepare(
      "SELECT * FROM savings_goals WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .first();
    return success(
      {
        ...toCamelCaseGoal(created),
        isOwner: true,
        isShared: false,
        members: [],
      },
      201,
    );
  }

  // Aporte a meta (transferencia desde cuenta O ingreso directo a la meta)
  if (
    path.startsWith("/goals/") &&
    path.endsWith("/contribute") &&
    method === "POST"
  ) {
    const goalId = sanitizeIdentifier(path.split("/")[2]);
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const rawAccountId = sanitizeIdentifier(body.accountId);
    const isDirectIncome =
      body.isDirectIncome === true ||
      !rawAccountId ||
      rawAccountId === "direct-goal";
    const amount = sanitizeAmount(body.amount, false, false);
    if (amount === null) return error("Monto de aporte inválido", 400);

    const hasGoalAccess = await verifyGoalWriteAccess(env.DB, goalId, userId);
    if (!hasGoalAccess) {
      return error(
        "Acceso denegado: no tienes permisos de edición sobre esta meta",
        403,
      );
    }

    const goal = await env.DB.prepare(
      "SELECT * FROM savings_goals WHERE id = ?",
    )
      .bind(goalId)
      .first();
    if (!goal) return error("Meta no encontrada", 404);

    let effectiveAccountId = "direct-goal";
    let effectiveType = "income";
    let effectiveCategoryId =
      sanitizeIdentifier(body.categoryId) || "cat-contribution";
    if (effectiveCategoryId === "cat-savings") {
      effectiveCategoryId = "cat-contribution";
    }
    let effectiveDesc = `Ingreso directo a meta: ${goal.name}`;
    let txCurrency = String(goal.currency || "ARS");
    let originAmount = amount;
    let goalAmount = amount;

    if (!isDirectIncome) {
      // ── RLS: Verificar que la cuenta origen pertenezca o sea compartida con permisos de edición
      const ownsAccount = await verifyAccountWriteAccess(
        env.DB,
        rawAccountId,
        userId,
      );
      if (!ownsAccount) {
        return error(
          "Acceso denegado: la cuenta seleccionada no te pertenece o es de solo lectura",
          403,
        );
      }
      const originAcc = await env.DB.prepare(
        "SELECT currency FROM accounts WHERE id = ?",
      )
        .bind(rawAccountId)
        .first();
      txCurrency = String(originAcc?.currency || goal.currency || "ARS");

      // Si la cuenta origen tiene distinta moneda que la meta:
      // `amount` es el monto que ingresa a la meta (goal.currency), y `fromAmount` (o `toAmount`) permite especificar cuánto sale de la cuenta origen.
      // O si se envía `fromAmount`, sale `fromAmount` de la cuenta origen y entra `amount` a la meta.
      if (txCurrency !== String(goal.currency || "ARS")) {
        const parsedFrom =
          body.fromAmount != null
            ? sanitizeAmount(body.fromAmount, false, false)
            : body.toAmount != null
              ? sanitizeAmount(body.toAmount, false, false)
              : null;
        if (!parsedFrom || parsedFrom <= 0) {
          return error(
            `La cuenta origen está en ${txCurrency} y la meta en ${goal.currency}. Indica el monto convertido a descontar de la cuenta.`,
            400,
          );
        }
        originAmount = parsedFrom;
        goalAmount = amount;
      }

      effectiveAccountId = rawAccountId;
      effectiveType = "expense";
      effectiveCategoryId = "cat-savings";
      effectiveDesc = `Aporte a meta: ${goal.name}`;
    }

    const txId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const date = sanitizeDate(body.date);
    const note =
      body.note != null ? sanitizeText(body.note, 400) || null : null;

    const originAmountCents = Math.round(originAmount * 100);
    const goalAmountCents = Math.round(goalAmount * 100);

    await env.DB.prepare(
      `INSERT INTO transactions (id, user_id, author_name, account_id, category_id, type, amount, amount_cents, to_amount, to_amount_cents, currency, description, note, date, goal_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        txId,
        userId,
        userDisplayName,
        effectiveAccountId,
        effectiveCategoryId,
        effectiveType,
        originAmount,
        originAmountCents,
        goalAmount,
        goalAmountCents,
        txCurrency,
        sanitizeText(effectiveDesc, 160),
        note,
        date,
        goalId,
      )
      .run();

    const updatedGoal = await env.DB.prepare(
      "SELECT * FROM savings_goals WHERE id = ?",
    )
      .bind(goalId)
      .first();
    const [enrichedGoal] = await enrichResourcesWithShared(
      env.DB,
      "goal",
      updatedGoal ? [updatedGoal] : [],
      userId,
      toCamelCaseGoal,
    );
    const createdTx = await env.DB.prepare(
      "SELECT * FROM transactions WHERE id = ? AND user_id = ?",
    )
      .bind(txId, userId)
      .first();

    await logSharedAudit(env.DB, {
      resourceType: "goal",
      resourceId: goalId,
      userId,
      userName: userDisplayName,
      action: "goal_contribute",
      detail: `Aportó ${goal.currency} ${amount}`,
    });

    return success({
      goal: enrichedGoal,
      transaction: toCamelCaseTransaction(createdTx),
    });
  }

  // Retiro de meta
  if (
    path.startsWith("/goals/") &&
    path.endsWith("/withdraw") &&
    method === "POST"
  ) {
    const goalId = sanitizeIdentifier(path.split("/")[2]);
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const accountId = sanitizeIdentifier(body.accountId);
    const amount = sanitizeAmount(body.amount, false, false);
    if (amount === null) return error("Monto de retiro inválido", 400);

    const hasGoalAccess = await verifyGoalWriteAccess(env.DB, goalId, userId);
    if (!hasGoalAccess) {
      return error(
        "Acceso denegado: no tienes permisos de edición sobre esta meta",
        403,
      );
    }

    const goal = await env.DB.prepare(
      "SELECT * FROM savings_goals WHERE id = ?",
    )
      .bind(goalId)
      .first();
    if (!goal) return error("Meta no encontrada", 404);

    // ── RLS: Verificar que la cuenta destino pertenezca o sea compartida con permisos de edición
    const ownsAccount = await verifyAccountWriteAccess(
      env.DB,
      accountId,
      userId,
    );
    if (!ownsAccount) {
      return error(
        "Acceso denegado: la cuenta seleccionada no te pertenece o es de solo lectura",
        403,
      );
    }

    const destAcc = await env.DB.prepare(
      "SELECT currency FROM accounts WHERE id = ?",
    )
      .bind(accountId)
      .first();
    const destCurrency = String(destAcc?.currency || goal.currency || "ARS");

    let destAccountAmount = amount;
    const goalWithdrawAmount = amount;

    if (destCurrency !== String(goal.currency || "ARS")) {
      const parsedTo =
        body.toAmount != null
          ? sanitizeAmount(body.toAmount, false, false)
          : null;
      if (!parsedTo || parsedTo <= 0) {
        return error(
          `La meta está en ${goal.currency} y la cuenta destino en ${destCurrency}. Indica el monto convertido a acreditar en la cuenta.`,
          400,
        );
      }
      destAccountAmount = parsedTo;
    }

    const txId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const date = sanitizeDate(body.date);
    const note =
      body.note != null ? sanitizeText(body.note, 400) || null : null;

    const destAmountCents = Math.round(destAccountAmount * 100);
    const goalWithdrawCents = Math.round(goalWithdrawAmount * 100);

    await env.DB.prepare(
      `INSERT INTO transactions (id, user_id, author_name, account_id, category_id, type, amount, amount_cents, to_amount, to_amount_cents, currency, description, note, date, goal_id)
       VALUES (?, ?, ?, ?, 'cat-savings', 'income', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        txId,
        userId,
        userDisplayName,
        accountId,
        destAccountAmount,
        destAmountCents,
        goalWithdrawAmount,
        goalWithdrawCents,
        destCurrency,
        sanitizeText(`Retiro de meta: ${goal.name}`, 160),
        note,
        date,
        goalId,
      )
      .run();

    const updatedGoal = await env.DB.prepare(
      "SELECT * FROM savings_goals WHERE id = ?",
    )
      .bind(goalId)
      .first();
    const [enrichedGoal] = await enrichResourcesWithShared(
      env.DB,
      "goal",
      updatedGoal ? [updatedGoal] : [],
      userId,
      toCamelCaseGoal,
    );
    const createdTx = await env.DB.prepare(
      "SELECT * FROM transactions WHERE id = ? AND user_id = ?",
    )
      .bind(txId, userId)
      .first();

    await logSharedAudit(env.DB, {
      resourceType: "goal",
      resourceId: goalId,
      userId,
      userName: userDisplayName,
      action: "goal_withdraw",
      detail: `Retiró ${goal.currency} ${amount}`,
    });

    return success({
      goal: enrichedGoal,
      transaction: toCamelCaseTransaction(createdTx),
    });
  }

  if (path.startsWith("/goals/") && method === "GET") {
    const id = sanitizeIdentifier(path.split("/")[2]);
    const row = await env.DB.prepare(
      `SELECT * FROM savings_goals g
       WHERE g.id = ?
         AND (
           g.user_id = ?
           OR EXISTS (
             SELECT 1 FROM shared_members sm
             WHERE sm.resource_type = 'goal' AND sm.resource_id = g.id AND sm.user_id = ?
           )
         )`,
    )
      .bind(id, userId, userId)
      .first();
    if (!row) return error("Meta no encontrada", 404);
    const [enriched] = await enrichResourcesWithShared(
      env.DB,
      "goal",
      [row],
      userId,
      toCamelCaseGoal,
    );
    return success(enriched);
  }

  if (path.startsWith("/goals/") && method === "PATCH") {
    const id = sanitizeIdentifier(path.split("/")[2]);
    const hasAccess = await verifyGoalWriteAccess(env.DB, id, userId);
    if (!hasAccess) {
      return error(
        "Meta no encontrada o sin permisos de edición (solo lectura)",
        403,
      );
    }

    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const fields: string[] = [];
    const values: any[] = [];

    if (body.name !== undefined) {
      const cleanName = sanitizeText(body.name, 80);
      if (!cleanName) return error("Nombre de meta inválido", 400);
      fields.push("name = ?");
      values.push(cleanName);
    }
    if (body.targetAmount !== undefined) {
      const targetAmount = sanitizeAmount(body.targetAmount, false, false);
      if (targetAmount === null) return error("Monto objetivo inválido", 400);
      fields.push("target_amount = ?", "target_amount_cents = ?");
      values.push(targetAmount, Math.round(targetAmount * 100));
    }
    if (body.currentAmount !== undefined) {
      const currentAmount = sanitizeAmount(body.currentAmount, true, false);
      if (currentAmount === null) return error("Monto actual inválido", 400);
      fields.push("current_amount = ?", "current_amount_cents = ?");
      values.push(currentAmount, Math.round(currentAmount * 100));
    }
    if (body.currency !== undefined) {
      fields.push("currency = ?");
      values.push(sanitizeCurrency(body.currency));
    }
    if (body.deadline !== undefined) {
      fields.push("deadline = ?");
      values.push(
        body.deadline && /^\d{4}-\d{2}-\d{2}$/.test(String(body.deadline))
          ? String(body.deadline)
          : null,
      );
    }
    if (body.icon !== undefined) {
      fields.push("icon = ?");
      values.push(sanitizeIcon(body.icon, "piggy-bank"));
    }
    if (body.color !== undefined) {
      fields.push("color = ?");
      values.push(sanitizeColor(body.color));
    }
    if (body.status !== undefined) {
      const validStatuses = ["active", "completed", "paused"];
      if (validStatuses.includes(body.status)) {
        fields.push("status = ?");
        values.push(body.status);
      }
    }

    if (fields.length > 0) {
      fields.push("updated_at = datetime('now')");
      values.push(id);
      await env.DB.prepare(
        `UPDATE savings_goals SET ${fields.join(", ")} WHERE id = ?`,
      )
        .bind(...values)
        .run();

      await logSharedAudit(env.DB, {
        resourceType: "goal",
        resourceId: id,
        userId,
        userName: userDisplayName,
        action: "goal_updated",
        detail: body.name
          ? `Actualizó meta "${sanitizeText(body.name, 80)}"`
          : "Actualizó meta",
      });
    }

    const updated = await env.DB.prepare(
      "SELECT * FROM savings_goals WHERE id = ?",
    )
      .bind(id)
      .first();
    if (!updated) return error("Meta no encontrada", 404);
    const [enriched] = await enrichResourcesWithShared(
      env.DB,
      "goal",
      [updated],
      userId,
      toCamelCaseGoal,
    );
    return success(enriched);
  }

  if (path.startsWith("/goals/") && method === "DELETE") {
    const id = sanitizeIdentifier(path.split("/")[2]);
    // Verificar propiedad antes de ejecutar cualquier borrado (protege shared_audit_logs)
    const owned = await env.DB.prepare(
      "SELECT id FROM savings_goals WHERE id = ? AND user_id = ?",
    )
      .bind(id, userId)
      .first();
    if (!owned) {
      return error("Meta no encontrada o no eres el propietario", 404);
    }

    await env.DB.batch([
      env.DB.prepare(
        "DELETE FROM shared_members WHERE resource_type = 'goal' AND resource_id = ? AND owner_id = ?",
      ).bind(id, userId),
      env.DB.prepare(
        "DELETE FROM share_invites WHERE resource_type = 'goal' AND resource_id = ? AND owner_id = ?",
      ).bind(id, userId),
      env.DB.prepare(
        "DELETE FROM shared_audit_logs WHERE resource_type = 'goal' AND resource_id = ?",
      ).bind(id),
      env.DB.prepare(
        "DELETE FROM savings_goals WHERE id = ? AND user_id = ?",
      ).bind(id, userId),
    ]);
    return success(null);
  }

  return error("Ruta no encontrada", 404);
}
