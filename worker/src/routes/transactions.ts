import { json, error, success } from "../lib/response";
import {
  sanitizeText,
  sanitizeIdentifier,
  sanitizeCurrency,
  sanitizeDate,
  sanitizeTags,
  resolveCentsAndAmount,
  parseSafeJsonBody,
} from "../lib/sanitize";
import {
  verifyAccountOwnership,
  verifyAccountWriteAccess,
  verifyGoalOwnership,
  verifyGoalWriteAccess,
  verifyCategoryAccess,
  logSharedAudit,
} from "../lib/rls";
import { toCamelCaseTransaction } from "../lib/formatters";
import type { Env, AuthenticatedUser } from "../types";

export async function handleTransactions(
  request: Request,
  env: Env,
  url: URL,
  user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const { userId, displayName: userDisplayName } = user;

  if (path === "/transactions" && method === "GET") {
    const accountId = sanitizeIdentifier(url.searchParams.get("accountId"));
    const categoryId = sanitizeIdentifier(url.searchParams.get("categoryId"));
    const goalId = sanitizeIdentifier(url.searchParams.get("goalId"));
    const typeParam = url.searchParams.get("type");
    const type =
      typeParam && ["income", "expense", "transfer"].includes(typeParam)
        ? typeParam
        : "";
    const startDate = url.searchParams.get("startDate");
    const endDate = url.searchParams.get("endDate");
    const page = Math.max(
      1,
      parseInt(url.searchParams.get("page") || "1", 10) || 1,
    );
    // Límite máximo de 100 registros por página para evitar volcados masivos
    const pageSize = Math.min(
      100,
      Math.max(
        1,
        parseInt(url.searchParams.get("pageSize") || "30", 10) || 30,
      ),
    );
    const offset = (page - 1) * pageSize;

    const conditions: string[] = [];
    const bindings: any[] = [];

    if (accountId) {
      const hasAccess = await verifyAccountOwnership(
        env.DB,
        accountId,
        userId,
      );
      if (!hasAccess) {
        return json({
          data: [],
          total: 0,
          page,
          pageSize,
          hasNextPage: false,
        });
      }
      conditions.push("(account_id = ? OR to_account_id = ?)");
      bindings.push(accountId, accountId);
    } else if (goalId) {
      const hasAccess = await verifyGoalOwnership(env.DB, goalId, userId);
      if (!hasAccess) {
        return json({
          data: [],
          total: 0,
          page,
          pageSize,
          hasNextPage: false,
        });
      }
      conditions.push("goal_id = ?");
      bindings.push(goalId);
    } else {
      conditions.push(
        `(user_id = ?
          OR EXISTS (
            SELECT 1 FROM shared_members sm
            WHERE sm.resource_type = 'account'
              AND (sm.resource_id = transactions.account_id OR sm.resource_id = transactions.to_account_id)
              AND sm.user_id = ?
          )
          OR EXISTS (
            SELECT 1 FROM shared_members sm
            WHERE sm.resource_type = 'goal' AND sm.resource_id = transactions.goal_id AND sm.user_id = ?
          ))`,
      );
      bindings.push(userId, userId, userId);
    }

    if (categoryId) {
      conditions.push("category_id = ?");
      bindings.push(categoryId);
    }
    if (goalId && accountId) {
      conditions.push("goal_id = ?");
      bindings.push(goalId);
    }
    if (type) {
      conditions.push("type = ?");
      bindings.push(type);
    }
    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      conditions.push("date >= ?");
      bindings.push(startDate);
    }
    if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      conditions.push("date <= ?");
      bindings.push(endDate);
    }

    const whereClause = `WHERE ${conditions.join(" AND ")}`;

    const countQuery = `SELECT COUNT(*) as count FROM transactions ${whereClause}`;
    const listQuery = `SELECT * FROM transactions ${whereClause} ORDER BY date DESC, created_at DESC LIMIT ? OFFSET ?`;
    const [countRes, rowsRes] = await env.DB.batch([
      env.DB.prepare(countQuery).bind(...bindings),
      env.DB.prepare(listQuery).bind(...bindings, pageSize, offset),
    ]);
    const total = Number(((countRes.results || [])[0] as any)?.count || 0);
    const data = ((rowsRes.results || []) as any[]).map(toCamelCaseTransaction);

    return json({
      data,
      total,
      page,
      pageSize,
      hasNextPage: offset + data.length < total,
    });
  }

  if (path === "/transactions" && method === "POST") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const rawAccountId = sanitizeIdentifier(body.accountId);
    const rawCategoryId = sanitizeIdentifier(body.categoryId);
    const toAccountId = body.toAccountId
      ? sanitizeIdentifier(body.toAccountId)
      : null;
    const goalId = body.goalId ? sanitizeIdentifier(body.goalId) : null;

    const validTxTypes = ["income", "expense", "transfer"];
    if (!validTxTypes.includes(body.type)) {
      return error("Tipo de transacción inválido", 400);
    }

    const resolvedAmount = resolveCentsAndAmount(
      body.amount,
      body.amountCents,
      false,
      false,
    );
    if (!resolvedAmount) {
      return error("El monto debe ser un número positivo válido", 400);
    }
    const { amount, cents: amountCents } = resolvedAmount;

    const isDirectGoalIncome =
      Boolean(goalId) &&
      body.type === "income" &&
      (!rawAccountId || rawAccountId === "direct-goal");

    const accountId = isDirectGoalIncome ? "direct-goal" : rawAccountId;
    const categoryId =
      isDirectGoalIncome && (!rawCategoryId || rawCategoryId === "cat-savings")
        ? "cat-contribution"
        : rawCategoryId;

    const canUseCategory = await verifyCategoryAccess(
      env.DB,
      categoryId,
      userId,
    );
    if (!canUseCategory) {
      return error("La categoría seleccionada no existe o no te pertenece", 400);
    }

    if (!isDirectGoalIncome) {
      // ── RLS: Verificar permiso de escritura en la cuenta origen (bloquea 'viewer')
      const canWriteOrigin = await verifyAccountWriteAccess(
        env.DB,
        accountId,
        userId,
      );
      if (!canWriteOrigin) {
        return error(
          "Acceso denegado: la cuenta origen no existe o tienes permiso de solo lectura",
          403,
        );
      }
    }

    // ── RLS: Si hay cuenta destino, verificar permiso de escritura también
    if (toAccountId) {
      const canWriteDest = await verifyAccountWriteAccess(
        env.DB,
        toAccountId,
        userId,
      );
      if (!canWriteDest) {
        return error(
          "Acceso denegado: la cuenta destino no existe o tienes permiso de solo lectura",
          403,
        );
      }
    }

    // ── RLS: Si hay meta asociada, verificar permiso de escritura
    if (goalId) {
      const canWriteGoal = await verifyGoalWriteAccess(env.DB, goalId, userId);
      if (!canWriteGoal) {
        return error(
          "Acceso denegado: la meta de ahorro no existe o tienes permiso de solo lectura",
          403,
        );
      }
    }

    // ── Control de Idempotencia anti-duplicación (para cola offline y reintentos)
    const idempotencyKey = body.idempotencyKey
      ? sanitizeIdentifier(body.idempotencyKey, 64)
      : null;

    if (idempotencyKey) {
      const existingByIdem = await env.DB.prepare(
        "SELECT * FROM transactions WHERE user_id = ? AND idempotency_key = ? LIMIT 1",
      )
        .bind(userId, idempotencyKey)
        .first();
      if (existingByIdem) {
        return success(toCamelCaseTransaction(existingByIdem), 200);
      }
    }

    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const description = sanitizeText(body.description, 160);
    const note =
      body.note != null ? sanitizeText(body.note, 400) || null : null;
    const currency = sanitizeCurrency(body.currency);
    const date = sanitizeDate(body.date);

    const resolvedToAmount =
      body.toAmount != null || body.toAmountCents != null
        ? resolveCentsAndAmount(body.toAmount, body.toAmountCents, false, false)
        : null;
    const toAmountCents = resolvedToAmount ? resolvedToAmount.cents : null;
    const toAmount = resolvedToAmount ? resolvedToAmount.amount : null;

    // Etiquetas, comprobante y división entre categorías (splits)
    const cleanTags = sanitizeTags(body.tags);
    const tagsJson = cleanTags.length > 0 ? JSON.stringify(cleanTags) : null;
    const receiptUri =
      typeof body.receiptUri === "string" && body.receiptUri.trim().length > 0
        ? sanitizeText(body.receiptUri, 500)
        : null;
    let splitsJson: string | null = null;
    if (Array.isArray(body.splits) && body.splits.length > 0) {
      const sanitizedSplits: {
        categoryId: string;
        amount: number;
        amountCents: number;
        note?: string;
      }[] = [];
      let sumCents = 0;
      for (const s of body.splits.slice(0, 10)) {
        const sCat = sanitizeIdentifier(s?.categoryId);
        const sAmt = resolveCentsAndAmount(s?.amount, s?.amountCents, false, false);
        if (!sCat || !sAmt) continue;
        sumCents += sAmt.cents;
        sanitizedSplits.push({
          categoryId: sCat,
          amount: sAmt.amount,
          amountCents: sAmt.cents,
          ...(s?.note ? { note: sanitizeText(s.note, 80) } : {}),
        });
      }
      if (sanitizedSplits.length > 0 && Math.abs(sumCents - amountCents) > 1) {
        return error(
          "La suma de las divisiones por categoría debe coincidir con el monto total",
          400,
        );
      }
      if (sanitizedSplits.length > 0) {
        splitsJson = JSON.stringify(sanitizedSplits);
      }
    }

    try {
      await env.DB.prepare(
        `INSERT INTO transactions (id, user_id, author_name, account_id, category_id, type, amount, amount_cents, currency, description, note, date, to_account_id, to_amount, to_amount_cents, goal_id, idempotency_key, tags, receipt_uri, splits)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          userId,
          userDisplayName,
          accountId,
          categoryId,
          body.type,
          amount,
          amountCents,
          currency,
          description,
          note,
          date,
          toAccountId,
          toAmount,
          toAmountCents,
          goalId,
          idempotencyKey,
          tagsJson,
          receiptUri,
          splitsJson,
        )
        .run();
    } catch (insertErr: any) {
      if (
        idempotencyKey &&
        String(insertErr?.message || "").includes("UNIQUE")
      ) {
        const existingRace = await env.DB.prepare(
          "SELECT * FROM transactions WHERE user_id = ? AND idempotency_key = ? LIMIT 1",
        )
          .bind(userId, idempotencyKey)
          .first();
        if (existingRace) {
          return success(toCamelCaseTransaction(existingRace), 200);
        }
      }
      throw insertErr;
    }

    const created = await env.DB.prepare(
      "SELECT * FROM transactions WHERE id = ?",
    )
      .bind(id)
      .first();
    return success(toCamelCaseTransaction(created), 201);
  }

  if (path.startsWith("/transactions/") && method === "GET") {
    const id = sanitizeIdentifier(path.split("/")[2]);
    const row = await env.DB.prepare(
      "SELECT * FROM transactions WHERE id = ?",
    )
      .bind(id)
      .first();
    if (!row) return error("Transacción no encontrada", 404);

    const canRead =
      row.user_id === userId ||
      (row.account_id &&
        row.account_id !== "direct-goal" &&
        (await verifyAccountOwnership(env.DB, String(row.account_id), userId))) ||
      (row.to_account_id &&
        (await verifyAccountOwnership(
          env.DB,
          String(row.to_account_id),
          userId,
        ))) ||
      (row.goal_id &&
        (await verifyGoalOwnership(env.DB, String(row.goal_id), userId)));
    if (!canRead) return error("Transacción no encontrada", 404);

    return success(toCamelCaseTransaction(row));
  }

  if (path.startsWith("/transactions/") && method === "PATCH") {
    const id = sanitizeIdentifier(path.split("/")[2]);
    const existing = await env.DB.prepare(
      "SELECT * FROM transactions WHERE id = ?",
    )
      .bind(id)
      .first();
    if (!existing) return error("Transacción no encontrada", 404);

    // Verificar permisos de escritura sobre TODAS las entidades impactadas (cuenta origen, cuenta destino y meta)
    let canWrite = false;
    if (existing.account_id && existing.account_id !== "direct-goal") {
      canWrite = await verifyAccountWriteAccess(
        env.DB,
        String(existing.account_id),
        userId,
      );
    } else if (existing.goal_id) {
      canWrite = await verifyGoalWriteAccess(
        env.DB,
        String(existing.goal_id),
        userId,
      );
    }
    if (canWrite && existing.to_account_id) {
      canWrite = await verifyAccountWriteAccess(
        env.DB,
        String(existing.to_account_id),
        userId,
      );
    }
    if (canWrite && existing.goal_id && existing.account_id !== "direct-goal") {
      canWrite = await verifyGoalWriteAccess(
        env.DB,
        String(existing.goal_id),
        userId,
      );
    }
    if (!canWrite) {
      return error(
        "Acceso denegado: no tienes permisos de edición sobre este movimiento",
        403,
      );
    }

    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const fields: string[] = [];
    const values: any[] = [];

    const changeNotes: string[] = [];
    if (body.description !== undefined) {
      const nextDesc = sanitizeText(body.description, 160);
      if (nextDesc !== existing.description) {
        changeNotes.push(`Descripción: "${existing.description || ""}" → "${nextDesc}"`);
      }
      fields.push("description = ?");
      values.push(nextDesc);
    }
    if (body.note !== undefined) {
      fields.push("note = ?");
      values.push(
        body.note != null ? sanitizeText(body.note, 400) || null : null,
      );
      changeNotes.push("Nota actualizada");
    }
    if (body.amount !== undefined || body.amountCents !== undefined) {
      const resolved = resolveCentsAndAmount(
        body.amount,
        body.amountCents,
        false,
        false,
      );
      if (!resolved) return error("Monto inválido", 400);
      const oldAmt =
        existing.amount_cents != null
          ? Number(existing.amount_cents) / 100
          : Number(existing.amount || 0);
      if (resolved.amount !== oldAmt) {
        changeNotes.push(`Monto: ${oldAmt} → ${resolved.amount}`);
      }
      fields.push("amount = ?", "amount_cents = ?");
      values.push(resolved.amount, resolved.cents);
    }
    if (body.toAmount !== undefined || body.toAmountCents !== undefined) {
      if (body.toAmount === null && body.toAmountCents == null) {
        fields.push("to_amount = ?", "to_amount_cents = ?");
        values.push(null, null);
      } else {
        const resolved = resolveCentsAndAmount(
          body.toAmount,
          body.toAmountCents,
          false,
          false,
        );
        if (!resolved) return error("Monto destino inválido", 400);
        fields.push("to_amount = ?", "to_amount_cents = ?");
        values.push(resolved.amount, resolved.cents);
      }
    }
    if (body.date !== undefined) {
      const nextDate = sanitizeDate(body.date);
      if (nextDate !== existing.date) {
        changeNotes.push(`Fecha: ${existing.date} → ${nextDate}`);
      }
      fields.push("date = ?");
      values.push(nextDate);
    }
    if (body.categoryId !== undefined) {
      const nextCatId = sanitizeIdentifier(body.categoryId);
      const validCat = await verifyCategoryAccess(env.DB, nextCatId, userId);
      if (!validCat) {
        return error("La categoría seleccionada no existe o no te pertenece", 400);
      }
      if (nextCatId !== existing.category_id) {
        changeNotes.push("Categoría modificada");
      }
      fields.push("category_id = ?");
      values.push(nextCatId);
    }
    if (body.tags !== undefined) {
      const cleanTags = sanitizeTags(body.tags);
      fields.push("tags = ?");
      values.push(cleanTags.length > 0 ? JSON.stringify(cleanTags) : null);
      changeNotes.push("Etiquetas actualizadas");
    }
    if (body.receiptUri !== undefined) {
      const cleanUri =
        typeof body.receiptUri === "string" && body.receiptUri.trim().length > 0
          ? sanitizeText(body.receiptUri, 500)
          : null;
      fields.push("receipt_uri = ?");
      values.push(cleanUri);
      changeNotes.push(cleanUri ? "Comprobante adjuntado" : "Comprobante eliminado");
    }

    if (fields.length > 0) {
      // Registrar historial de modificaciones en edit_history (máximo últimas 20 ediciones)
      let prevHistory: any[] = [];
      try {
        if (existing.edit_history && typeof existing.edit_history === "string") {
          const parsedHist = JSON.parse(existing.edit_history);
          if (Array.isArray(parsedHist)) prevHistory = parsedHist;
        }
      } catch {
        prevHistory = [];
      }
      if (changeNotes.length > 0) {
        prevHistory.unshift({
          editedAt: new Date().toISOString(),
          editorName: userDisplayName || "Usuario",
          summary: changeNotes.join(" · "),
        });
        fields.push("edit_history = ?");
        values.push(JSON.stringify(prevHistory.slice(0, 20)));
      }
      fields.push("updated_at = datetime('now')");
      values.push(id);
      await env.DB.prepare(
        `UPDATE transactions SET ${fields.join(", ")} WHERE id = ?`,
      )
        .bind(...values)
        .run();

      if (existing.account_id && existing.account_id !== "direct-goal") {
        await logSharedAudit(env.DB, {
          resourceType: "account",
          resourceId: String(existing.account_id),
          userId,
          userName: userDisplayName,
          action: "tx_updated",
          detail: `Editó movimiento "${sanitizeText(body.description ?? existing.description, 80)}"`,
        });
      }
    }

    const updated = await env.DB.prepare(
      "SELECT * FROM transactions WHERE id = ?",
    )
      .bind(id)
      .first();
    if (!updated) return error("Transacción no encontrada", 404);
    return success(toCamelCaseTransaction(updated));
  }

  if (path.startsWith("/transactions/") && method === "DELETE") {
    const id = sanitizeIdentifier(path.split("/")[2]);
    const existing = await env.DB.prepare(
      "SELECT * FROM transactions WHERE id = ?",
    )
      .bind(id)
      .first();
    if (!existing) return error("Transacción no encontrada", 404);

    // Verificar permiso de escritura sobre TODAS las entidades afectadas antes de eliminar
    let canWrite = false;
    if (existing.account_id && existing.account_id !== "direct-goal") {
      canWrite = await verifyAccountWriteAccess(
        env.DB,
        String(existing.account_id),
        userId,
      );
    } else if (existing.goal_id) {
      canWrite = await verifyGoalWriteAccess(
        env.DB,
        String(existing.goal_id),
        userId,
      );
    }
    if (canWrite && existing.to_account_id) {
      canWrite = await verifyAccountWriteAccess(
        env.DB,
        String(existing.to_account_id),
        userId,
      );
    }
    if (canWrite && existing.goal_id && existing.account_id !== "direct-goal") {
      canWrite = await verifyGoalWriteAccess(
        env.DB,
        String(existing.goal_id),
        userId,
      );
    }
    if (!canWrite) {
      return error(
        "Acceso denegado: no tienes permisos para eliminar este movimiento",
        403,
      );
    }

    const deleteStmts: any[] = [];

    // Si el movimiento era un pago de resumen de tarjeta, conciliar statement_payments y paid_amount_cents
    if (existing.statement_id) {
      const linkedPayment = await env.DB.prepare(
        "SELECT id, amount_cents FROM statement_payments WHERE transaction_id = ? LIMIT 1",
      )
        .bind(id)
        .first();
      const reverseCents = linkedPayment
        ? Math.round(Number(linkedPayment.amount_cents || 0))
        : Math.round(
            Number(existing.to_amount_cents ?? existing.amount_cents ?? 0),
          );
      if (linkedPayment) {
        deleteStmts.push(
          env.DB.prepare("DELETE FROM statement_payments WHERE id = ?").bind(
            String(linkedPayment.id),
          ),
        );
      }
      if (reverseCents > 0) {
        deleteStmts.push(
          env.DB.prepare(
            `UPDATE credit_card_statements
             SET paid_amount_cents = MAX(0, paid_amount_cents - ?),
                 status = CASE
                   WHEN MAX(0, paid_amount_cents - ?) >= total_due_cents AND total_due_cents > 0 THEN 'paid_full'
                   WHEN MAX(0, paid_amount_cents - ?) > 0 THEN 'paid_partial'
                   ELSE 'closed'
                 END,
                 updated_at = datetime('now')
             WHERE id = ?`,
          ).bind(
            reverseCents,
            reverseCents,
            reverseCents,
            String(existing.statement_id),
          ),
        );
      }
    }

    deleteStmts.push(
      env.DB.prepare("DELETE FROM transactions WHERE id = ?").bind(id),
    );
    await env.DB.batch(deleteStmts);

    if (existing.account_id && existing.account_id !== "direct-goal") {
      await logSharedAudit(env.DB, {
        resourceType: "account",
        resourceId: String(existing.account_id),
        userId,
        userName: userDisplayName,
        action: "tx_deleted",
        detail: `Eliminó movimiento "${String(existing.description || "Movimiento")}"`,
      });
    }

    return success(null);
  }

  return error("Ruta no encontrada", 404);
}

