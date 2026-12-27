import { error, success } from "../lib/response";
import {
  sanitizeText,
  sanitizeIdentifier,
  sanitizeAmount,
  sanitizeDate,
  parseSafeJsonBody,
} from "../lib/sanitize";
import { verifyAccountOwnership, verifyAccountWriteAccess } from "../lib/rls";
import { toCamelCaseStatement } from "../lib/formatters";
import { processDueInstallments } from "./installments";
import type { Env, AuthenticatedUser } from "../types";

export async function handleStatements(
  request: Request,
  env: Env,
  url: URL,
  user: AuthenticatedUser,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const { userId } = user;

  // GET /statements?accountId=...
  if (path === "/statements" && method === "GET") {
    const accountId = sanitizeIdentifier(url.searchParams.get("accountId"));
    let query = `
      SELECT s.* FROM credit_card_statements s
      WHERE (s.user_id = ? OR EXISTS (
        SELECT 1 FROM shared_members sm
        WHERE sm.resource_type = 'account' AND sm.resource_id = s.account_id AND sm.user_id = ?
      ))
    `;
    const params: any[] = [userId, userId];

    if (accountId) {
      const hasAccess = await verifyAccountOwnership(env.DB, accountId, userId);
      if (!hasAccess) return success([]);
      query += " AND s.account_id = ?";
      params.push(accountId);
    }

    query += " ORDER BY s.closing_date DESC";

    const rows = (
      await env.DB.prepare(query)
        .bind(...params)
        .all()
    ).results as any[];

    // Adjuntar el historial individual de pagos parciales/totales a cada resumen
    if (rows.length === 0) return success([]);

    const statementIds = rows.map((r) => String(r.id));
    const placeholders = statementIds.map(() => "?").join(",");
    const paymentsRows = (
      await env.DB.prepare(
        `SELECT sp.*,
                fa.name AS from_account_name,
                CASE
                  WHEN sp.amount_cents >= s.total_due_cents THEN 'full'
                  WHEN sp.amount_cents = s.minimum_due_cents THEN 'minimum'
                  ELSE 'partial'
                END AS payment_type
         FROM statement_payments sp
         JOIN credit_card_statements s ON sp.statement_id = s.id
         LEFT JOIN accounts fa ON sp.from_account_id = fa.id
         WHERE sp.statement_id IN (${placeholders})
         ORDER BY sp.date DESC, sp.created_at DESC`,
      )
        .bind(...statementIds)
        .all()
    ).results as any[];

    const paymentsByStmt = new Map<string, any[]>();
    for (const p of paymentsRows) {
      const sId = String(p.statement_id);
      const list = paymentsByStmt.get(sId) ?? [];
      list.push(p);
      paymentsByStmt.set(sId, list);
    }

    return success(
      rows.map((r) =>
        toCamelCaseStatement(r, paymentsByStmt.get(String(r.id)) ?? []),
      ),
    );
  }

  // POST /statements/generate
  // Genera un resumen del período para una tarjeta de crédito con control de duplicación por período
  if (path === "/statements/generate" && method === "POST") {
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const accountId = sanitizeIdentifier(body.accountId);
    if (!accountId) return error("La cuenta es obligatoria", 400);

    const hasAccess = await verifyAccountWriteAccess(env.DB, accountId, userId);
    if (!hasAccess)
      return error("No tienes permiso de escritura en esta tarjeta", 403);

    const account = await env.DB.prepare("SELECT * FROM accounts WHERE id = ?")
      .bind(accountId)
      .first();

    if (!account || account.type !== "credit") {
      return error("La cuenta debe ser una tarjeta de crédito", 400);
    }

    const closingDay = Math.min(
      28,
      Math.max(1, Number(account.closing_day || 20)),
    );
    const dueDay = Math.min(28, Math.max(1, Number(account.due_day || 5)));

    // Calcular fechas del período
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth(); // 0-based
    const closingDate = sanitizeDate(
      body.closingDate ||
        `${curYear}-${String(curMonth + 1).padStart(2, "0")}-${String(closingDay).padStart(2, "0")}`,
    );

    const closeParts = closingDate.split("-");
    const closeYear = parseInt(closeParts[0] || String(curYear), 10);
    const closeMonth1 = parseInt(closeParts[1] || String(curMonth + 1), 10);
    const closeDayNum = parseInt(closeParts[2] || String(closingDay), 10);

    // Si el día de vencimiento es posterior al día de cierre (ej. cierre día 15, vence día 25),
    // el vencimiento por defecto ocurre en el mismo mes; si es menor o igual (ej. cierre 24, vence 5), pasa al mes siguiente.
    const defaultDueYear =
      dueDay > closeDayNum
        ? closeYear
        : closeMonth1 === 12
          ? closeYear + 1
          : closeYear;
    const defaultDueMonth1 =
      dueDay > closeDayNum ? closeMonth1 : (closeMonth1 % 12) + 1;

    const dueDate = sanitizeDate(
      body.dueDate ||
        `${defaultDueYear}-${String(defaultDueMonth1).padStart(2, "0")}-${String(dueDay).padStart(2, "0")}`,
    );

    if (dueDate <= closingDate) {
      return error(
        "La fecha de vencimiento debe ser posterior a la fecha de cierre",
        400,
      );
    }

    // Control anti-duplicación: verificar si ya existe un resumen cerrado para esta tarjeta en el mismo mes de cierre (YYYY-MM)
    const closingMonthPrefix = closingDate.slice(0, 7);
    const existingForPeriod = await env.DB.prepare(
      `SELECT id, closing_date FROM credit_card_statements
       WHERE account_id = ? AND substr(closing_date, 1, 7) = ?
       LIMIT 1`,
    )
      .bind(accountId, closingMonthPrefix)
      .first();

    if (existingForPeriod) {
      return error(
        `Ya existe un resumen emitido para el período ${closingMonthPrefix} (cierre ${existingForPeriod.closing_date})`,
        409,
      );
    }

    // Period start = día siguiente al último resumen cerrado, o 1 mes antes del cierre
    const lastStatement = await env.DB.prepare(
      `SELECT * FROM credit_card_statements
       WHERE account_id = ? AND closing_date < ?
       ORDER BY closing_date DESC LIMIT 1`,
    )
      .bind(accountId, closingDate)
      .first();

    let periodStart: string;
    if (lastStatement && lastStatement.closing_date) {
      const prevClose = new Date(
        `${String(lastStatement.closing_date)}T12:00:00Z`,
      );
      prevClose.setUTCDate(prevClose.getUTCDate() + 1);
      periodStart = prevClose.toISOString().slice(0, 10);
    } else {
      const periodStartDate = new Date(`${closingDate}T12:00:00Z`);
      periodStartDate.setUTCMonth(periodStartDate.getUTCMonth() - 1);
      periodStartDate.setUTCDate(periodStartDate.getUTCDate() + 1);
      periodStart = periodStartDate.toISOString().slice(0, 10);
    }

    // Asegurar que las cuotas 2..N vencidas hasta la fecha de cierre estén devengadas
    await processDueInstallments(env.DB, closingDate, userId);

    // Consumos directos en 1 pago vs compras en cuotas registradas en el período (sin duplicar contablemente)
    const chargesRes = await env.DB.prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN installment_id IS NULL THEN amount_cents ELSE 0 END), 0) AS one_off_cents,
         COALESCE(SUM(CASE WHEN installment_id IS NOT NULL THEN amount_cents ELSE 0 END), 0) AS installment_tx_cents
       FROM transactions
       WHERE account_id = ? AND type = 'expense'
         AND date BETWEEN ? AND ?`,
    )
      .bind(accountId, periodStart, closingDate)
      .first();

    const chargesCents = Number(chargesRes?.one_off_cents || 0);
    const installmentsCents = Number(chargesRes?.installment_tx_cents || 0);

    let previousBalanceCents = 0;
    if (lastStatement) {
      previousBalanceCents = Math.max(
        0,
        Number(lastStatement.total_due_cents || 0) -
          Number(lastStatement.paid_amount_cents || 0),
      );
    }

    const rawInterestCents =
      body.interestCents !== undefined && body.interestCents !== null
        ? Number(body.interestCents)
        : 0;
    const interestCents = Number.isFinite(rawInterestCents)
      ? Math.max(0, Math.round(rawInterestCents))
      : 0;
    const totalDueCents =
      previousBalanceCents + chargesCents + installmentsCents + interestCents;
    const minimumDueCents = Math.round(totalDueCents * 0.1);

    // Detectar pagos adelantados hechos durante el período (sin statement_id aún)
    // para acreditarlos automáticamente y evitar doble cobro al cerrar el resumen
    const advancePaymentsRows = (
      await env.DB.prepare(
        `SELECT id, account_id AS from_account_id, user_id, author_name,
                COALESCE(to_amount_cents, amount_cents) AS paid_cents,
                currency, date, note
         FROM transactions
         WHERE to_account_id = ? AND type = 'transfer' AND statement_id IS NULL
           AND date BETWEEN ? AND ?
         ORDER BY date ASC, created_at ASC`,
      )
        .bind(accountId, periodStart, closingDate)
        .all()
    ).results as any[];

    const advancePaidCents = advancePaymentsRows.reduce(
      (sum, r) => sum + Math.max(0, Number(r.paid_cents || 0)),
      0,
    );
    const initialPaidCents = Math.min(totalDueCents, advancePaidCents);
    const initialStatus =
      totalDueCents > 0 && initialPaidCents >= totalDueCents
        ? "paid_full"
        : initialPaidCents > 0
          ? "paid_partial"
          : "closed";

    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const cardCurrency = String(account.currency || "ARS");

    const batchStmts: any[] = [
      env.DB.prepare(
        `INSERT INTO credit_card_statements (
           id, user_id, account_id, period_start, closing_date, due_date,
           previous_balance_cents, charges_cents, installments_cents,
           interest_cents, total_due_cents, minimum_due_cents,
           paid_amount_cents, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        id,
        userId,
        accountId,
        periodStart,
        closingDate,
        dueDate,
        previousBalanceCents,
        chargesCents,
        installmentsCents,
        interestCents,
        totalDueCents,
        minimumDueCents,
        initialPaidCents,
        initialStatus,
      ),
    ];

    for (const adv of advancePaymentsRows) {
      const paymentId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      const paidCents = Math.max(1, Number(adv.paid_cents || 0));
      batchStmts.push(
        env.DB.prepare(
          "UPDATE transactions SET statement_id = ? WHERE id = ? AND statement_id IS NULL",
        ).bind(id, String(adv.id)),
        env.DB.prepare(
          `INSERT INTO statement_payments (
             id, statement_id, account_id, from_account_id, transaction_id,
             user_id, author_name, amount_cents, currency, date, note
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          paymentId,
          id,
          accountId,
          String(adv.from_account_id),
          String(adv.id),
          String(adv.user_id || userId),
          String(adv.author_name || user.displayName || "Usuario"),
          paidCents,
          cardCurrency,
          String(adv.date || closingDate),
          String(adv.note || "Pago adelantado acreditado al cierre"),
        ),
      );
    }

    await env.DB.batch(batchStmts);

    const created = await env.DB.prepare(
      "SELECT * FROM credit_card_statements WHERE id = ?",
    )
      .bind(id)
      .first();

    const createdPayments = (
      await env.DB.prepare(
        `SELECT sp.*,
                fa.name AS from_account_name,
                CASE
                  WHEN sp.amount_cents >= s.total_due_cents THEN 'full'
                  WHEN sp.amount_cents = s.minimum_due_cents THEN 'minimum'
                  ELSE 'partial'
                END AS payment_type
         FROM statement_payments sp
         JOIN credit_card_statements s ON sp.statement_id = s.id
         LEFT JOIN accounts fa ON sp.from_account_id = fa.id
         WHERE sp.statement_id = ?
         ORDER BY sp.date DESC, sp.created_at DESC`,
      )
        .bind(id)
        .all()
    ).results as any[];

    return success(toCamelCaseStatement(created, createdPayments), 201);
  }

  // POST /statements/:id/pay
  // Registra el pago total o parcial de un resumen en statement_payments y transactions
  if (
    path.startsWith("/statements/") &&
    path.endsWith("/pay") &&
    method === "POST"
  ) {
    const statementId = sanitizeIdentifier(path.split("/")[2]);
    const parsed = await parseSafeJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const statement = await env.DB.prepare(
      `SELECT s.*, a.currency AS account_currency, a.name AS account_name
       FROM credit_card_statements s
       JOIN accounts a ON s.account_id = a.id
       WHERE s.id = ?
         AND (a.user_id = ? OR EXISTS (
           SELECT 1 FROM shared_members sm
           WHERE sm.resource_type = 'account'
             AND sm.resource_id = s.account_id
             AND sm.user_id = ?
             AND sm.role IN ('owner', 'editor')
         ))`,
    )
      .bind(statementId, userId, userId)
      .first();

    if (!statement) {
      return error(
        "Resumen no encontrado o tienes permiso de solo lectura",
        403,
      );
    }
    if (statement.status === "paid_full") {
      return error("Este resumen ya se encuentra pagado en su totalidad", 409);
    }

    const fromAccountId = sanitizeIdentifier(body.fromAccountId);
    if (!fromAccountId) {
      return error("Debes seleccionar una cuenta de origen", 400);
    }
    if (fromAccountId === String(statement.account_id)) {
      return error(
        "La cuenta de pago no puede ser la misma tarjeta de crédito",
        400,
      );
    }

    const hasFromAccess = await verifyAccountWriteAccess(
      env.DB,
      fromAccountId,
      userId,
    );
    if (!hasFromAccess) {
      return error("No tienes permiso de escritura en la cuenta de pago", 403);
    }

    const fromAccount = await env.DB.prepare(
      "SELECT id, currency FROM accounts WHERE id = ?",
    )
      .bind(fromAccountId)
      .first();
    if (!fromAccount) {
      return error("La cuenta de origen seleccionada no existe", 404);
    }

    const payAmount = sanitizeAmount(body.amount, false, false);
    if (payAmount === null || payAmount <= 0) {
      return error("El importe a pagar debe ser mayor a 0", 400);
    }

    const cardCurrency = String(statement.account_currency || "ARS");
    const fromCurrency = String(fromAccount.currency || cardCurrency);
    const payAmountCents = Math.round((payAmount + Number.EPSILON) * 100);

    // Soporte multimoneda: si la cuenta de origen tiene distinta moneda, exigir fromAmount explícito
    let debitCents = payAmountCents;
    if (fromCurrency !== cardCurrency) {
      const parsedFromAmount = sanitizeAmount(body.fromAmount, false, false);
      if (parsedFromAmount === null || parsedFromAmount <= 0) {
        return error(
          `Debes indicar el importe en ${fromCurrency} (fromAmount) para pagar un resumen en ${cardCurrency}`,
          400,
        );
      }
      debitCents = Math.round((parsedFromAmount + Number.EPSILON) * 100);
    }

    const idempotencyKey = body.idempotencyKey
      ? sanitizeIdentifier(body.idempotencyKey, 64)
      : null;
    if (idempotencyKey) {
      const existingTx = await env.DB.prepare(
        "SELECT id FROM transactions WHERE user_id = ? AND idempotency_key = ? LIMIT 1",
      )
        .bind(userId, idempotencyKey)
        .first();
      if (existingTx) {
        const currentStmt = await env.DB.prepare(
          "SELECT * FROM credit_card_statements WHERE id = ?",
        )
          .bind(statementId)
          .first();
        return success(toCamelCaseStatement(currentStmt, []));
      }
    }

    const txId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const paymentId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const txDate = sanitizeDate(
      body.date || new Date().toISOString().slice(0, 10),
    );
    const txNote = sanitizeText(
      body.note || `Pago de resumen vencimiento ${statement.due_date}`,
      200,
    );

    // 1. Insertar transacción de transferencia (vinculada con statement_id + soporte multimoneda)
    // 2. Insertar registro histórico en statement_payments
    // 3. Incrementar atómicamente paid_amount_cents para evitar pérdida de actualizaciones concurrentes
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO transactions (
           id, user_id, author_name, account_id, to_account_id,
           category_id, type, amount, amount_cents, to_amount, to_amount_cents,
           currency, description, note, date, statement_id, idempotency_key
         ) VALUES (?, ?, ?, ?, ?, 'cat-card-payment', 'transfer', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        txId,
        userId,
        user.displayName || "Usuario",
        fromAccountId,
        statement.account_id,
        debitCents / 100,
        debitCents,
        payAmountCents / 100,
        payAmountCents,
        fromCurrency,
        `Pago de tarjeta: ${statement.account_name || "Resumen"}`,
        txNote,
        txDate,
        statementId,
        idempotencyKey,
      ),
      env.DB.prepare(
        `INSERT INTO statement_payments (
           id, statement_id, account_id, from_account_id, transaction_id,
           user_id, author_name, amount_cents, currency, date, note
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        paymentId,
        statementId,
        statement.account_id,
        fromAccountId,
        txId,
        userId,
        user.displayName || "Usuario",
        payAmountCents,
        cardCurrency,
        txDate,
        txNote,
      ),
      env.DB.prepare(
        `UPDATE credit_card_statements
         SET paid_amount_cents = paid_amount_cents + ?,
             status = CASE
               WHEN paid_amount_cents + ? >= total_due_cents THEN 'paid_full'
               ELSE 'paid_partial'
             END,
             updated_at = datetime('now')
         WHERE id = ?`,
      ).bind(payAmountCents, payAmountCents, statementId),
    ]);

    const updated = await env.DB.prepare(
      "SELECT * FROM credit_card_statements WHERE id = ?",
    )
      .bind(statementId)
      .first();

    const payments = (
      await env.DB.prepare(
        `SELECT sp.*,
                fa.name AS from_account_name,
                CASE
                  WHEN sp.amount_cents >= s.total_due_cents THEN 'full'
                  WHEN sp.amount_cents = s.minimum_due_cents THEN 'minimum'
                  ELSE 'partial'
                END AS payment_type
         FROM statement_payments sp
         JOIN credit_card_statements s ON sp.statement_id = s.id
         LEFT JOIN accounts fa ON sp.from_account_id = fa.id
         WHERE sp.statement_id = ?
         ORDER BY sp.date DESC, sp.created_at DESC`,
      )
        .bind(statementId)
        .all()
    ).results as any[];

    return success(toCamelCaseStatement(updated, payments));
  }

  return error("Ruta de resúmenes no encontrada", 404);
}
