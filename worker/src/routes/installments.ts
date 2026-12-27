import { json, error, success } from "../lib/response";
import {
  sanitizeText,
  sanitizeIdentifier,
  sanitizeAmount,
  sanitizeDate,
  parseSafeJsonBody,
} from "../lib/sanitize";
import {
  verifyAccountOwnership,
  verifyAccountWriteAccess,
  verifyCategoryAccess,
} from "../lib/rls";
import {
  toCamelCaseInstallment,
  splitInstallmentsCents,
} from "../lib/formatters";
import type { Env, AuthenticatedUser, D1DatabaseType } from "../types";

/**
 * Calcula la fecha de vencimiento de la cuota k (1-based) a partir de first_due_date (YYYY-MM-DD).
 */
function computeInstallmentDueDate(
  firstDueDate: string,
  installmentNumber: number,
): string {
  const parts = firstDueDate.split("-");
  const baseYear = parseInt(parts[0] || "2026", 10);
  const baseMonth0 = Math.max(0, parseInt(parts[1] || "1", 10) - 1);
  const baseDay = Math.max(1, Math.min(28, parseInt(parts[2] || "1", 10)));

  const targetMonthTotal = baseMonth0 + (installmentNumber - 1);
  const targetYear = baseYear + Math.floor(targetMonthTotal / 12);
  const targetMonth0 = targetMonthTotal % 12;

  const daysInTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth0 + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(baseDay, daysInTargetMonth);

  return `${targetYear}-${String(targetMonth0 + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

/**
 * Genera automáticamente las transacciones correspondientes a las cuotas 2..N
 * cuyo mes/fecha de vencimiento ya llegó (`dueDate <= todayStr`).
 * Garantiza distribución exacta de centavos (`splitInstallmentsCents`),
 * idempotencia por `inst-${plan.id}-${k}` y cierre del plan a `'completed'`.
 */
export async function processDueInstallments(
  db: D1DatabaseType,
  todayStr?: string,
  filterUserId?: string,
): Promise<number> {
  const localDate = todayStr || new Date().toISOString().slice(0, 10);
  let query = `
    SELECT i.*, a.currency AS account_currency,
           t1.category_id AS initial_category_id,
           t1.author_name AS initial_author_name
    FROM credit_card_installments i
    INNER JOIN accounts a ON i.account_id = a.id
    LEFT JOIN transactions t1 ON i.transaction_id = t1.id
    WHERE i.status = 'active'
  `;
  const params: any[] = [];
  if (filterUserId) {
    query += ` AND (i.user_id = ? OR EXISTS (
      SELECT 1 FROM shared_members sm
      WHERE sm.resource_type = 'account' AND sm.resource_id = i.account_id AND sm.user_id = ?
    ))`;
    params.push(filterUserId, filterUserId);
  }

  const rows = (
    await db
      .prepare(query)
      .bind(...params)
      .all()
  ).results as any[];

  let generatedCount = 0;

  for (const plan of rows) {
    const planId = String(plan.id);
    const planUserId = String(plan.user_id);
    const accountId = String(plan.account_id);
    const totalCents = Math.round(Number(plan.total_amount_cents || 0));
    const count = Math.max(1, Math.trunc(Number(plan.installments_count || 1)));
    const firstDueDate = String(
      plan.first_due_date || localDate,
    ).slice(0, 10);

    const schedule = splitInstallmentsCents(totalCents, count);

    const existingRows = (
      await db
        .prepare(
          "SELECT installment_number FROM transactions WHERE installment_id = ?",
        )
        .bind(planId)
        .all()
    ).results as any[];

    const existingNums = new Set<number>(
      existingRows.map((r) => Number(r.installment_number)),
    );

    const categoryId = String(plan.initial_category_id || "cat-other-exp");
    const authorName = String(plan.initial_author_name || "Usuario");
    const currency = String(plan.account_currency || "ARS");

    for (let k = 1; k <= count; k++) {
      if (existingNums.has(k)) continue;

      const dueDateK = computeInstallmentDueDate(firstDueDate, k);
      if (dueDateK > localDate) continue;

      const idempotencyKey = `inst-${planId}-${k}`;
      const dupCheck = await db
        .prepare(
          "SELECT id FROM transactions WHERE user_id = ? AND idempotency_key = ?",
        )
        .bind(planUserId, idempotencyKey)
        .first();
      if (dupCheck) {
        existingNums.add(k);
        continue;
      }

      const cuotaCents = schedule[k - 1] ?? Math.round(totalCents / count);
      const txId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);

      try {
        await db
          .prepare(
            `INSERT INTO transactions (
               id, user_id, author_name, account_id, category_id, type,
               amount, amount_cents, currency, description, date,
               installment_id, installment_number, installments_total, idempotency_key
             ) VALUES (?, ?, ?, ?, ?, 'expense', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            txId,
            planUserId,
            authorName,
            accountId,
            categoryId,
            cuotaCents / 100,
            cuotaCents,
            currency,
            `${plan.description} (Cuota ${k}/${count})`,
            dueDateK,
            planId,
            k,
            count,
            idempotencyKey,
          )
          .run();
        generatedCount++;
      } catch (err: any) {
        if (!String(err?.message || "").includes("UNIQUE")) {
          console.error("[processDueInstallments error]", planId, k, err);
          continue;
        }
      }

      existingNums.add(k);
    }

    if (existingNums.size >= count) {
      await db
        .prepare(
          "UPDATE credit_card_installments SET status = 'completed' WHERE id = ?",
        )
        .bind(planId)
        .run();
    }
  }

  return generatedCount;
}

export async function handleInstallments(
  request: Request,
  env: Env,
  url: URL,
  user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const { userId } = user;

  // GET /installments?accountId=...
  if (path === "/installments" && method === "GET") {
    const accountId = sanitizeIdentifier(url.searchParams.get("accountId"));
    let query = `
      SELECT i.*,
             (SELECT COUNT(*) FROM transactions t WHERE t.installment_id = i.id) AS paid_installments_count,
             (i.total_amount_cents - (SELECT COALESCE(SUM(t.amount_cents), 0) FROM transactions t WHERE t.installment_id = i.id)) AS remaining_amount_cents
      FROM credit_card_installments i
      WHERE (i.user_id = ? OR EXISTS (
        SELECT 1 FROM shared_members sm
        WHERE sm.resource_type = 'account' AND sm.resource_id = i.account_id AND sm.user_id = ?
      ))
    `;
    const params: any[] = [userId, userId];

    if (accountId) {
      const hasAccess = await verifyAccountOwnership(env.DB, accountId, userId);
      if (!hasAccess) return success([]);
      query += " AND i.account_id = ?";
      params.push(accountId);
    }

    query += " ORDER BY i.created_at DESC";

    const rows = (await env.DB.prepare(query).bind(...params).all()).results;
    return success(rows.map(toCamelCaseInstallment));
  }

  // POST /installments
  if (path === "/installments" && method === "POST") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const accountId = sanitizeIdentifier(body.accountId);
    if (!accountId) return error("La cuenta de tarjeta es requerida", 400);

    const hasAccess = await verifyAccountWriteAccess(env.DB, accountId, userId);
    if (!hasAccess)
      return error(
        "No tienes permisos de escritura en esta tarjeta de crédito",
        403,
      );

    const account = await env.DB.prepare(
      "SELECT * FROM accounts WHERE id = ?",
    )
      .bind(accountId)
      .first();

    if (!account || account.type !== "credit") {
      return error("La cuenta debe ser una tarjeta de crédito", 400);
    }

    const description = sanitizeText(body.description, 160);
    if (!description) return error("La descripción es obligatoria", 400);

    const totalAmount = sanitizeAmount(body.totalAmount, false, false);
    if (totalAmount === null || totalAmount <= 0) {
      return error("El monto total debe ser mayor a 0", 400);
    }

    const cashPrice =
      body.cashPrice != null
        ? sanitizeAmount(body.cashPrice, false, false) ?? totalAmount
        : totalAmount;

    const installmentsCount = Math.trunc(Number(body.installmentsCount));
    if (isNaN(installmentsCount) || installmentsCount < 2 || installmentsCount > 60) {
      return error("La cantidad de cuotas debe ser entre 2 y 60", 400);
    }

    const totalAmountCents = Math.round(totalAmount * 100);
    const cashPriceCents = Math.round(cashPrice * 100);
    const schedule = splitInstallmentsCents(totalAmountCents, installmentsCount);
    const installmentAmountCents = schedule[0];
    const firstDueDate = sanitizeDate(body.firstDueDate || new Date().toISOString().slice(0, 10));

    const installmentId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const txId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const rawCatId = sanitizeIdentifier(body.categoryId) || "cat-other-exp";
    const validCat = await verifyCategoryAccess(env.DB, rawCatId, userId);
    const categoryId = validCat ? rawCatId : "cat-other-exp";

    // 1. Insertar primera cuota en transactions PRIMERO (para cumplir FK de credit_card_installments.transaction_id -> transactions.id)
    // 2. Insertar plan de cuotas en credit_card_installments referenciando txId
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO transactions (
           id, user_id, author_name, account_id, category_id, type,
           amount, amount_cents, currency, description, date,
           installment_id, installment_number, installments_total, idempotency_key
         ) VALUES (?, ?, ?, ?, ?, 'expense', ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      ).bind(
        txId,
        userId,
        user.displayName || "Usuario",
        accountId,
        categoryId,
        installmentAmountCents / 100,
        installmentAmountCents,
        account.currency || "ARS",
        `${description} (Cuota 1/${installmentsCount})`,
        firstDueDate,
        installmentId,
        installmentsCount,
        `inst-${installmentId}-1`,
      ),
      env.DB.prepare(
        `INSERT INTO credit_card_installments (
           id, user_id, account_id, transaction_id, description,
           total_amount_cents, cash_price_cents, installments_count,
           installment_amount_cents, first_due_date, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      ).bind(
        installmentId,
        userId,
        accountId,
        txId,
        description,
        totalAmountCents,
        cashPriceCents,
        installmentsCount,
        installmentAmountCents,
        firstDueDate,
      ),
    ]);

    // Si firstDueDate es de meses anteriores, procesar cuotas vencidas adicionales
    await processDueInstallments(
      env.DB,
      new Date().toISOString().slice(0, 10),
      userId,
    );

    const created = await env.DB.prepare(
      `SELECT i.*,
              (SELECT COUNT(*) FROM transactions t WHERE t.installment_id = i.id) AS paid_installments_count,
              (i.total_amount_cents - (SELECT COALESCE(SUM(t.amount_cents), 0) FROM transactions t WHERE t.installment_id = i.id)) AS remaining_amount_cents
       FROM credit_card_installments i WHERE i.id = ?`,
    )
      .bind(installmentId)
      .first();

    return success(toCamelCaseInstallment(created), 201);
  }

  // POST /installments/:id/prepay
  // Adelanta 1..N (o todas) las cuotas futuras de un plan activo.
  // Si se indica fromAccountId, registra además el pago desde esa cuenta para liberar cupo de inmediato sin aumentar deuda del período.
  if (
    path.startsWith("/installments/") &&
    path.endsWith("/prepay") &&
    method === "POST"
  ) {
    const id = sanitizeIdentifier(path.split("/")[2]);
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const plan = await env.DB.prepare(
      `SELECT i.*, a.currency AS account_currency, a.name AS account_name,
              t1.category_id AS initial_category_id
       FROM credit_card_installments i
       INNER JOIN accounts a ON i.account_id = a.id
       LEFT JOIN transactions t1 ON i.transaction_id = t1.id
       WHERE i.id = ?`,
    )
      .bind(id)
      .first();

    if (!plan) return error("Plan de cuotas no encontrado", 404);
    if (plan.status !== "active") {
      return error("Este plan de cuotas ya no se encuentra activo", 409);
    }

    const accountId = String(plan.account_id);
    const canWriteCard = await verifyAccountWriteAccess(
      env.DB,
      accountId,
      userId,
    );
    if (!canWriteCard) {
      return error(
        "No tienes permisos de escritura en esta tarjeta de crédito",
        403,
      );
    }

    const fromAccountId = body.fromAccountId
      ? sanitizeIdentifier(body.fromAccountId)
      : null;

    let fromAccount: any = null;
    if (fromAccountId) {
      if (fromAccountId === accountId) {
        return error(
          "La cuenta de pago no puede ser la misma tarjeta de crédito",
          400,
        );
      }
      const canWriteFrom = await verifyAccountWriteAccess(
        env.DB,
        fromAccountId,
        userId,
      );
      if (!canWriteFrom) {
        return error("No tienes permiso de escritura en la cuenta de pago", 403);
      }
      fromAccount = await env.DB.prepare("SELECT * FROM accounts WHERE id = ?")
        .bind(fromAccountId)
        .first();
      if (!fromAccount) {
        return error("La cuenta de origen seleccionada no existe", 404);
      }
    }

    const totalCents = Math.round(Number(plan.total_amount_cents || 0));
    const count = Math.max(1, Math.trunc(Number(plan.installments_count || 1)));
    const schedule = splitInstallmentsCents(totalCents, count);

    const existingRows = (
      await env.DB.prepare(
        "SELECT installment_number FROM transactions WHERE installment_id = ?",
      )
        .bind(id)
        .all()
    ).results as any[];

    const existingNums = new Set<number>(
      existingRows.map((r) => Number(r.installment_number)),
    );

    const missingNums: number[] = [];
    for (let k = 1; k <= count; k++) {
      if (!existingNums.has(k)) missingNums.push(k);
    }

    if (missingNums.length === 0) {
      await env.DB.prepare(
        "UPDATE credit_card_installments SET status = 'completed' WHERE id = ?",
      )
        .bind(id)
        .run();
      return error("Todas las cuotas de este plan ya fueron registradas", 409);
    }

    const requestedCount =
      body.installmentsToPrepay === "all" || body.installmentsToPrepay == null
        ? missingNums.length
        : Math.trunc(Number(body.installmentsToPrepay));

    if (isNaN(requestedCount) || requestedCount < 1) {
      return error("Debes adelantar al menos 1 cuota", 400);
    }

    const selectedNums = missingNums.slice(
      0,
      Math.min(requestedCount, missingNums.length),
    );
    const totalPrepayCents = selectedNums.reduce(
      (sum, k) => sum + (schedule[k - 1] ?? Math.round(totalCents / count)),
      0,
    );

    const prepayDate = sanitizeDate(
      body.date || new Date().toISOString().slice(0, 10),
    );
    const customNote = body.note ? sanitizeText(body.note, 250) : null;
    const categoryId = String(plan.initial_category_id || "cat-other-exp");
    const cardCurrency = String(plan.account_currency || "ARS");
    const authorName = user.displayName || "Usuario";

    const statements: any[] = [];

    const planOwnerUserId = String(plan.user_id || userId);
    for (const k of selectedNums) {
      const cuotaCents = schedule[k - 1] ?? Math.round(totalCents / count);
      const txId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      statements.push(
        env.DB.prepare(
          `INSERT INTO transactions (
             id, user_id, author_name, account_id, category_id, type,
             amount, amount_cents, currency, description, note, date,
             installment_id, installment_number, installments_total, idempotency_key
           ) VALUES (?, ?, ?, ?, ?, 'expense', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          txId,
          planOwnerUserId,
          authorName,
          accountId,
          categoryId,
          cuotaCents / 100,
          cuotaCents,
          cardCurrency,
          `${plan.description} (Cuota ${k}/${count} - Adelantada)`,
          customNote ||
            (fromAccountId
              ? "Cuota adelantada y abonada desde cuenta"
              : "Cuota adelantada al período actual"),
          prepayDate,
          id,
          k,
          count,
          `inst-${id}-${k}`,
        ),
      );
    }

    if (fromAccountId && fromAccount) {
      const payTxId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      const fromCurrency = String(fromAccount.currency || cardCurrency);
      let debitCents = totalPrepayCents;
      if (fromCurrency !== cardCurrency) {
        const parsedFromAmount = sanitizeAmount(body.fromAmount, false, false);
        if (parsedFromAmount === null || parsedFromAmount <= 0) {
          return error(
            `Debes indicar el importe en ${fromCurrency} (fromAmount) para adelantar cuotas en ${cardCurrency}`,
            400,
          );
        }
        debitCents = Math.round((parsedFromAmount + Number.EPSILON) * 100);
      }

      const cuotasLabel =
        selectedNums.length === 1
          ? `Cuota ${selectedNums[0]}/${count}`
          : `Cuotas ${selectedNums[0]}-${selectedNums[selectedNums.length - 1]}/${count}`;

      statements.push(
        env.DB.prepare(
          `INSERT INTO transactions (
             id, user_id, author_name, account_id, to_account_id,
             category_id, type, amount, amount_cents, to_amount, to_amount_cents,
             currency, description, note, date, idempotency_key
           ) VALUES (?, ?, ?, ?, ?, 'cat-card-payment', 'transfer', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          payTxId,
          userId,
          authorName,
          fromAccountId,
          accountId,
          debitCents / 100,
          debitCents,
          totalPrepayCents / 100,
          totalPrepayCents,
          fromCurrency,
          `Pago adelantado: ${plan.description}`,
          customNote || `Adelanto ${cuotasLabel}`,
          prepayDate,
          `prepay-${id}-${selectedNums[0]}-${selectedNums[selectedNums.length - 1]}`,
        ),
      );
    }

    const willComplete = existingNums.size + selectedNums.length >= count;
    if (willComplete) {
      statements.push(
        env.DB.prepare(
          "UPDATE credit_card_installments SET status = 'completed' WHERE id = ?",
        ).bind(id),
      );
    }

    await env.DB.batch(statements);

    const updated = await env.DB.prepare(
      `SELECT i.*,
              (SELECT COUNT(*) FROM transactions t WHERE t.installment_id = i.id) AS paid_installments_count,
              (i.total_amount_cents - (SELECT COALESCE(SUM(t.amount_cents), 0) FROM transactions t WHERE t.installment_id = i.id)) AS remaining_amount_cents
       FROM credit_card_installments i WHERE i.id = ?`,
    )
      .bind(id)
      .first();

    return success({
      installment: toCamelCaseInstallment(updated),
      prepaidCount: selectedNums.length,
      prepaidAmount: totalPrepayCents / 100,
      prepaidAmountCents: totalPrepayCents,
    });
  }

  // POST /installments/:id/cancel
  if (path.startsWith("/installments/") && path.endsWith("/cancel") && method === "POST") {
    const id = sanitizeIdentifier(path.split("/")[2]);
    const row = await env.DB.prepare(
      "SELECT * FROM credit_card_installments WHERE id = ?",
    )
      .bind(id)
      .first();

    if (!row) return error("Plan de cuotas no encontrado", 404);

    const canWrite = await verifyAccountWriteAccess(
      env.DB,
      String(row.account_id),
      userId,
    );
    if (!canWrite) {
      return error(
        "No tienes permisos de escritura para cancelar este plan de cuotas",
        403,
      );
    }

    await env.DB.prepare(
      "UPDATE credit_card_installments SET status = 'cancelled' WHERE id = ?",
    )
      .bind(id)
      .run();

    return success({ success: true });
  }

  return error("Ruta de cuotas no encontrada", 404);
}

