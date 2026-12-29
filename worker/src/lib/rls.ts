import type { D1DatabaseType } from "../types";

export async function verifyAccountOwnership(
  db: D1DatabaseType,
  accountId: string,
  userId: string,
): Promise<boolean> {
  if (!accountId) return false;
  const row = await db
    .prepare(
      `SELECT a.id FROM accounts a
       WHERE a.id = ?
         AND (
           a.user_id = ?
           OR EXISTS (
             SELECT 1 FROM shared_members sm
             WHERE sm.resource_type = 'account' AND sm.resource_id = a.id AND sm.user_id = ?
           )
         )
       LIMIT 1`,
    )
    .bind(accountId, userId, userId)
    .first();
  return Boolean(row);
}

/** Verifica permiso de escritura en cuenta (propietario o miembro con rol 'owner'|'editor', excluyendo 'viewer') */
export async function verifyAccountWriteAccess(
  db: D1DatabaseType,
  accountId: string,
  userId: string,
): Promise<boolean> {
  if (!accountId) return false;
  const row = await db
    .prepare(
      `SELECT a.id FROM accounts a
       WHERE a.id = ?
         AND (
           a.user_id = ?
           OR EXISTS (
             SELECT 1 FROM shared_members sm
             WHERE sm.resource_type = 'account'
               AND sm.resource_id = a.id
               AND sm.user_id = ?
               AND sm.role IN ('owner', 'editor')
           )
         )
       LIMIT 1`,
    )
    .bind(accountId, userId, userId)
    .first();
  return Boolean(row);
}

export async function verifyGoalOwnership(
  db: D1DatabaseType,
  goalId: string,
  userId: string,
): Promise<boolean> {
  if (!goalId) return false;
  const row = await db
    .prepare(
      `SELECT g.id FROM savings_goals g
       WHERE g.id = ?
         AND (
           g.user_id = ?
           OR EXISTS (
             SELECT 1 FROM shared_members sm
             WHERE sm.resource_type = 'goal' AND sm.resource_id = g.id AND sm.user_id = ?
           )
         )
       LIMIT 1`,
    )
    .bind(goalId, userId, userId)
    .first();
  return Boolean(row);
}

/** Verifica permiso de escritura en meta (propietario o miembro con rol 'owner'|'editor', excluyendo 'viewer') */
export async function verifyGoalWriteAccess(
  db: D1DatabaseType,
  goalId: string,
  userId: string,
): Promise<boolean> {
  if (!goalId) return false;
  const row = await db
    .prepare(
      `SELECT g.id FROM savings_goals g
       WHERE g.id = ?
         AND (
           g.user_id = ?
           OR EXISTS (
             SELECT 1 FROM shared_members sm
             WHERE sm.resource_type = 'goal'
               AND sm.resource_id = g.id
               AND sm.user_id = ?
               AND sm.role IN ('owner', 'editor')
           )
         )
       LIMIT 1`,
    )
    .bind(goalId, userId, userId)
    .first();
  return Boolean(row);
}

/** Verifica que la categoría exista y pertenezca al sistema (user_id IS NULL) o al usuario actual */
export async function verifyCategoryAccess(
  db: D1DatabaseType,
  categoryId: string,
  userId: string,
): Promise<boolean> {
  if (!categoryId) return false;
  const row = await db
    .prepare(
      `SELECT id FROM categories
       WHERE id = ? AND (user_id IS NULL OR user_id = ?)
       LIMIT 1`,
    )
    .bind(categoryId, userId)
    .first();
  return Boolean(row);
}

/** Registra un evento en la bitácora de auditoría de recursos compartidos */
export async function logSharedAudit(
  db: D1DatabaseType,
  params: {
    resourceType: "account" | "goal";
    resourceId: string;
    userId: string;
    userName: string;
    action: string;
    detail: string;
  },
): Promise<void> {
  try {
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    await db
      .prepare(
        `INSERT INTO shared_audit_logs (id, resource_type, resource_id, user_id, user_name, action, detail)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        params.resourceType,
        params.resourceId,
        params.userId,
        params.userName || "Usuario",
        params.action,
        params.detail,
      )
      .run();
  } catch {
    // No bloquear operación principal si la tabla aún se está inicializando
  }
}

let legacyAlreadyClaimed = false;
let sharedSchemaInitialized = false;
const CURRENT_SCHEMA_VERSION = "2026-12-27-v5";

export async function ensureSharedSchema(db: D1DatabaseType): Promise<void> {
  if (sharedSchemaInitialized) return;
  try {
    // ── Optimización Cold-Start [P1-02]: verificar versión del esquema en 1 sola lectura
    try {
      const metaRow = await db
        .prepare("SELECT value FROM schema_meta WHERE key = 'version' LIMIT 1")
        .first();
      if (metaRow && metaRow.value === CURRENT_SCHEMA_VERSION) {
        sharedSchemaInitialized = true;
        return;
      }
    } catch {
      // La tabla schema_meta aún no existe; continuar con la migración completa
    }

    await db.batch([
      db.prepare(
        `CREATE TABLE IF NOT EXISTS schema_meta (
          key        TEXT PRIMARY KEY,
          value      TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
      ),
      db.prepare(
        `CREATE TABLE IF NOT EXISTS shared_members (
          id            TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
          resource_type TEXT NOT NULL CHECK (resource_type IN ('account', 'goal')),
          resource_id   TEXT NOT NULL,
          owner_id      TEXT NOT NULL,
          user_id       TEXT NOT NULL,
          display_name  TEXT NOT NULL DEFAULT 'Usuario',
          role          TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'editor', 'viewer')),
          created_at    TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(resource_type, resource_id, user_id)
        )`,
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_shared_members_user ON shared_members(user_id, resource_type)`,
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_shared_members_resource ON shared_members(resource_type, resource_id)`,
      ),
      db.prepare(
        `CREATE TABLE IF NOT EXISTS share_invites (
          code          TEXT PRIMARY KEY,
          resource_type TEXT NOT NULL CHECK (resource_type IN ('account', 'goal')),
          resource_id   TEXT NOT NULL,
          owner_id      TEXT NOT NULL,
          owner_name    TEXT NOT NULL DEFAULT 'Propietario',
          expires_at    TEXT NOT NULL,
          created_at    TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_share_invites_resource ON share_invites(resource_type, resource_id)`,
      ),
      db.prepare(
        `INSERT OR IGNORE INTO accounts (id, user_id, name, type, currency, balance, color, icon)
         VALUES ('direct-goal', 'system', 'Ingreso directo a meta', 'savings', 'ARS', 0, '#17b26a', 'piggy-bank')`,
      ),
      db.prepare(
        `INSERT OR IGNORE INTO categories (id, name, icon, color, type, is_default)
         VALUES ('cat-balance-adjustment', 'Ajuste de Saldo', 'scale-balance', '#64748b', 'expense', 1)`,
      ),
    ]);

    try {
      await db
        .prepare("ALTER TABLE transactions ADD COLUMN author_name TEXT")
        .run();
    } catch {
      // Columna ya existe
    }

    try {
      await db
        .prepare(
          "ALTER TABLE user_settings ADD COLUMN theme TEXT NOT NULL DEFAULT 'light'",
        )
        .run();
    } catch {
      // Columna ya existe
    }

    try {
      await db
        .prepare(
          "ALTER TABLE user_settings ADD COLUMN accent_theme TEXT NOT NULL DEFAULT 'crimson'",
        )
        .run();
    } catch {
      // Columna ya existe
    }

    // Columnas de precisión en centavos enteros (INTEGER), categorías por usuario, snapshots históricos e idempotencia
    const alterStatements = [
      "ALTER TABLE categories ADD COLUMN user_id TEXT",
      "ALTER TABLE accounts ADD COLUMN balance_cents INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE accounts ADD COLUMN credit_limit_cents INTEGER",
      "ALTER TABLE transactions ADD COLUMN amount_cents INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE transactions ADD COLUMN installment_id TEXT",
      "ALTER TABLE transactions ADD COLUMN installment_number INTEGER",
      "ALTER TABLE transactions ADD COLUMN installments_total INTEGER",
      "ALTER TABLE transactions ADD COLUMN idempotency_key TEXT",
      "ALTER TABLE transactions ADD COLUMN statement_id TEXT",
      "ALTER TABLE transactions ADD COLUMN category_name_snapshot TEXT",
      "ALTER TABLE transactions ADD COLUMN category_icon_snapshot TEXT",
      "ALTER TABLE transactions ADD COLUMN category_color_snapshot TEXT",
      "ALTER TABLE transactions ADD COLUMN to_amount REAL",
      "ALTER TABLE transactions ADD COLUMN to_amount_cents INTEGER",
      "ALTER TABLE savings_goals ADD COLUMN target_amount_cents INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE savings_goals ADD COLUMN current_amount_cents INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE recurring_expenses ADD COLUMN amount_cents INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE share_invites ADD COLUMN role TEXT NOT NULL DEFAULT 'editor'",
      "ALTER TABLE user_settings ADD COLUMN simulator_data TEXT",
    ];

    for (const sql of alterStatements) {
      try {
        await db.prepare(sql).run();
      } catch {
        // Columna ya existe
      }
    }

    // Tablas de Tarjetas de Crédito: Compras en cuotas y Resúmenes
    await db.batch([
      db.prepare(
        `CREATE TABLE IF NOT EXISTS credit_card_installments (
          id                       TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
          user_id                  TEXT    NOT NULL DEFAULT 'legacy',
          account_id               TEXT    NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
          transaction_id           TEXT    REFERENCES transactions(id) ON DELETE SET NULL,
          description              TEXT    NOT NULL,
          total_amount_cents       INTEGER NOT NULL CHECK (total_amount_cents > 0),
          cash_price_cents         INTEGER NOT NULL CHECK (cash_price_cents > 0),
          installments_count       INTEGER NOT NULL CHECK (installments_count > 1),
          installment_amount_cents INTEGER NOT NULL CHECK (installment_amount_cents > 0),
          first_due_date           TEXT    NOT NULL,
          status                   TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
          created_at               TEXT    NOT NULL DEFAULT (datetime('now'))
        )`,
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_installments_account ON credit_card_installments(account_id, status)`,
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_installments_user ON credit_card_installments(user_id, status)`,
      ),
      db.prepare(
        `CREATE TABLE IF NOT EXISTS credit_card_statements (
          id                     TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
          user_id                TEXT    NOT NULL DEFAULT 'legacy',
          account_id             TEXT    NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
          period_start           TEXT    NOT NULL,
          closing_date           TEXT    NOT NULL,
          due_date               TEXT    NOT NULL,
          previous_balance_cents INTEGER NOT NULL DEFAULT 0,
          charges_cents          INTEGER NOT NULL DEFAULT 0,
          installments_cents     INTEGER NOT NULL DEFAULT 0,
          interest_cents         INTEGER NOT NULL DEFAULT 0,
          total_due_cents        INTEGER NOT NULL,
          minimum_due_cents      INTEGER NOT NULL DEFAULT 0,
          paid_amount_cents      INTEGER NOT NULL DEFAULT 0,
          status                 TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'paid_partial', 'paid_full', 'overdue')),
          created_at             TEXT    NOT NULL DEFAULT (datetime('now')),
          updated_at             TEXT    NOT NULL DEFAULT (datetime('now'))
        )`,
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_statements_account ON credit_card_statements(account_id, closing_date DESC)`,
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_statements_user ON credit_card_statements(user_id, status)`,
      ),
      db.prepare(
        `CREATE TABLE IF NOT EXISTS budgets (
          id           TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
          user_id      TEXT    NOT NULL DEFAULT 'legacy',
          category_id  TEXT    NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
          currency     TEXT    NOT NULL DEFAULT 'ARS' CHECK (currency IN ('ARS','USD','EUR')),
          amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
          created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
          updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
          UNIQUE(user_id, category_id, currency)
        )`,
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_budgets_user ON budgets(user_id, currency)`,
      ),
      db.prepare(
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_idempotency
         ON transactions(user_id, idempotency_key)
         WHERE idempotency_key IS NOT NULL`,
      ),
      db.prepare(
        `CREATE TABLE IF NOT EXISTS statement_payments (
          id              TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
          statement_id    TEXT    NOT NULL REFERENCES credit_card_statements(id) ON DELETE CASCADE,
          account_id      TEXT    NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
          from_account_id TEXT    NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
          transaction_id  TEXT    REFERENCES transactions(id) ON DELETE SET NULL,
          user_id         TEXT    NOT NULL,
          author_name     TEXT,
          amount_cents    INTEGER NOT NULL CHECK (amount_cents > 0),
          currency        TEXT    NOT NULL DEFAULT 'ARS',
          date            TEXT    NOT NULL DEFAULT (date('now')),
          note            TEXT,
          created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
        )`,
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_statement_payments_stmt ON statement_payments(statement_id, date DESC)`,
      ),
      db.prepare(
        `CREATE TABLE IF NOT EXISTS shared_audit_logs (
          id            TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
          resource_type TEXT NOT NULL CHECK (resource_type IN ('account', 'goal')),
          resource_id   TEXT NOT NULL,
          user_id       TEXT NOT NULL,
          user_name     TEXT NOT NULL DEFAULT 'Usuario',
          action        TEXT NOT NULL,
          detail        TEXT NOT NULL,
          created_at    TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
      ),
      db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_shared_audit_resource ON shared_audit_logs(resource_type, resource_id, created_at DESC)`,
      ),
    ]);

    // Inicializar centavos para registros existentes que aún tengan 0 o NULL
    try {
      await db.batch([
        db.prepare(
          "UPDATE accounts SET balance_cents = CAST(ROUND(balance * 100) AS INTEGER) WHERE balance_cents = 0 AND balance != 0",
        ),
        db.prepare(
          "UPDATE accounts SET credit_limit_cents = CAST(ROUND(credit_limit * 100) AS INTEGER) WHERE credit_limit_cents IS NULL AND credit_limit IS NOT NULL",
        ),
        db.prepare(
          "UPDATE transactions SET amount_cents = CAST(ROUND(amount * 100) AS INTEGER) WHERE amount_cents = 0 AND amount != 0",
        ),
        db.prepare(
          "UPDATE savings_goals SET target_amount_cents = CAST(ROUND(target_amount * 100) AS INTEGER) WHERE target_amount_cents = 0 AND target_amount != 0",
        ),
        db.prepare(
          "UPDATE savings_goals SET current_amount_cents = CAST(ROUND(current_amount * 100) AS INTEGER) WHERE current_amount_cents = 0 AND current_amount != 0",
        ),
        db.prepare(
          "UPDATE recurring_expenses SET amount_cents = CAST(ROUND(amount * 100) AS INTEGER) WHERE amount_cents = 0 AND amount != 0",
        ),
      ]);
    } catch {
      // Ignorar si las tablas aún no tienen datos
    }

    await db.batch([
      db.prepare("DROP TRIGGER IF EXISTS update_balance_after_insert"),
      db.prepare(
        `CREATE TRIGGER IF NOT EXISTS update_balance_after_insert
         AFTER INSERT ON transactions
         BEGIN
           UPDATE accounts
           SET balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + CASE
                 WHEN NEW.type = 'income'   THEN COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 WHEN NEW.type = 'expense'  THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 WHEN NEW.type = 'transfer' THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 ELSE 0
               END,
               balance = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + CASE
                 WHEN NEW.type = 'income'   THEN COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 WHEN NEW.type = 'expense'  THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 WHEN NEW.type = 'transfer' THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 ELSE 0
               END) / 100.0,
               updated_at = datetime('now')
           WHERE id = NEW.account_id
             AND id != 'direct-goal';

           UPDATE accounts
           SET balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER)),
               balance = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))) / 100.0,
               updated_at = datetime('now')
           WHERE id = NEW.to_account_id
             AND NEW.to_account_id IS NOT NULL
             AND NEW.type = 'transfer';

           UPDATE savings_goals
           SET current_amount_cents = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                 WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 ELSE 0
               END),
               current_amount = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                 WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 ELSE 0
               END) / 100.0,
               status = CASE
                 WHEN (COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                   WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                   WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                   WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                   ELSE 0
                 END) >= COALESCE(target_amount_cents, CAST(ROUND(target_amount * 100) AS INTEGER)) THEN 'completed'
                 ELSE 'active'
               END,
               updated_at = datetime('now')
           WHERE id = NEW.goal_id
             AND NEW.goal_id IS NOT NULL;
         END`,
      ),
      db.prepare("DROP TRIGGER IF EXISTS update_balance_after_delete"),
      db.prepare(
        `CREATE TRIGGER IF NOT EXISTS update_balance_after_delete
         AFTER DELETE ON transactions
         BEGIN
           UPDATE accounts
           SET balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - CASE
                 WHEN OLD.type = 'income'   THEN COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 WHEN OLD.type = 'expense'  THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 WHEN OLD.type = 'transfer' THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 ELSE 0
               END,
               balance = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - CASE
                 WHEN OLD.type = 'income'   THEN COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 WHEN OLD.type = 'expense'  THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 WHEN OLD.type = 'transfer' THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 ELSE 0
               END) / 100.0,
               updated_at = datetime('now')
           WHERE id = OLD.account_id
             AND id != 'direct-goal';

           UPDATE accounts
           SET balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER)),
               balance = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))) / 100.0,
               updated_at = datetime('now')
           WHERE id = OLD.to_account_id
             AND OLD.to_account_id IS NOT NULL
             AND OLD.type = 'transfer';

           UPDATE savings_goals
           SET current_amount_cents = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                 WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 ELSE 0
               END),
               current_amount = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                 WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 ELSE 0
               END) / 100.0,
               status = CASE
                 WHEN (COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                   WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                   WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                   WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                   ELSE 0
                 END) >= COALESCE(target_amount_cents, CAST(ROUND(target_amount * 100) AS INTEGER)) THEN 'completed'
                 ELSE 'active'
               END,
               updated_at = datetime('now')
           WHERE id = OLD.goal_id
             AND OLD.goal_id IS NOT NULL;
         END`,
      ),
      db.prepare("DROP TRIGGER IF EXISTS update_balance_after_update"),
      db.prepare(
        `CREATE TRIGGER IF NOT EXISTS update_balance_after_update
         AFTER UPDATE ON transactions
         BEGIN
           -- Revertir valores antiguos (OLD)
           UPDATE accounts
           SET balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - CASE
                 WHEN OLD.type = 'income'   THEN COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 WHEN OLD.type = 'expense'  THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 WHEN OLD.type = 'transfer' THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 ELSE 0
               END,
               balance = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - CASE
                 WHEN OLD.type = 'income'   THEN COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 WHEN OLD.type = 'expense'  THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 WHEN OLD.type = 'transfer' THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                 ELSE 0
               END) / 100.0,
               updated_at = datetime('now')
           WHERE id = OLD.account_id
             AND id != 'direct-goal';

           UPDATE accounts
           SET balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER)),
               balance = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))) / 100.0,
               updated_at = datetime('now')
           WHERE id = OLD.to_account_id
             AND OLD.to_account_id IS NOT NULL
             AND OLD.type = 'transfer';

           UPDATE savings_goals
           SET current_amount_cents = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                 WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 ELSE 0
               END),
               current_amount = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                 WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                 ELSE 0
               END) / 100.0,
               updated_at = datetime('now')
           WHERE id = OLD.goal_id
             AND OLD.goal_id IS NOT NULL;

           -- Aplicar nuevos valores (NEW)
           UPDATE accounts
           SET balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + CASE
                 WHEN NEW.type = 'income'   THEN COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 WHEN NEW.type = 'expense'  THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 WHEN NEW.type = 'transfer' THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 ELSE 0
               END,
               balance = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + CASE
                 WHEN NEW.type = 'income'   THEN COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 WHEN NEW.type = 'expense'  THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 WHEN NEW.type = 'transfer' THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                 ELSE 0
               END) / 100.0,
               updated_at = datetime('now')
           WHERE id = NEW.account_id
             AND id != 'direct-goal';

           UPDATE accounts
           SET balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER)),
               balance = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))) / 100.0,
               updated_at = datetime('now')
           WHERE id = NEW.to_account_id
             AND NEW.to_account_id IS NOT NULL
             AND NEW.type = 'transfer';

           UPDATE savings_goals
           SET current_amount_cents = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                 WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 ELSE 0
               END),
               current_amount = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                 WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                 ELSE 0
               END) / 100.0,
               status = CASE
                 WHEN (COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                   WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                   WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                   WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                   ELSE 0
                 END) >= COALESCE(target_amount_cents, CAST(ROUND(target_amount * 100) AS INTEGER)) THEN 'completed'
                 ELSE 'active'
               END,
               updated_at = datetime('now')
           WHERE id = NEW.goal_id
             AND NEW.goal_id IS NOT NULL;
         END`,
      ),
      db
        .prepare(
          "INSERT OR REPLACE INTO schema_meta (key, value, updated_at) VALUES ('version', ?, datetime('now'))",
        )
        .bind(CURRENT_SCHEMA_VERSION),
    ]);

    // Migraciones aditivas v5 (no destructivas: nuevas columnas, tablas de patrimonio e índices de rendimiento)
    const v5AdditiveColumns = [
      "ALTER TABLE transactions ADD COLUMN tags TEXT",
      "ALTER TABLE transactions ADD COLUMN receipt_uri TEXT",
      "ALTER TABLE transactions ADD COLUMN splits TEXT",
      "ALTER TABLE transactions ADD COLUMN edit_history TEXT",
      "ALTER TABLE budgets ADD COLUMN period TEXT NOT NULL DEFAULT 'monthly'",
      "ALTER TABLE user_settings ADD COLUMN base_currency TEXT NOT NULL DEFAULT 'ARS'",
    ];
    for (const ddl of v5AdditiveColumns) {
      try {
        await db.prepare(ddl).run();
      } catch {
        // La columna ya existe
      }
    }

    await db.batch([
      db.prepare(
        `CREATE TABLE IF NOT EXISTS net_worth_items (
           id                  TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
           user_id             TEXT    NOT NULL,
           kind                TEXT    NOT NULL CHECK (kind IN ('asset','liability','investment')),
           name                TEXT    NOT NULL,
           category            TEXT    NOT NULL DEFAULT 'other',
           ticker              TEXT,
           quantity            REAL,
           avg_cost_cents      INTEGER,
           current_value_cents INTEGER NOT NULL DEFAULT 0,
           currency            TEXT    NOT NULL DEFAULT 'ARS' CHECK (currency IN ('ARS','USD','EUR')),
           notes               TEXT,
           created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
           updated_at          TEXT    NOT NULL DEFAULT (datetime('now'))
         )`,
      ),
      db.prepare(
        "CREATE INDEX IF NOT EXISTS idx_net_worth_items_user ON net_worth_items(user_id, kind)",
      ),
      db.prepare(
        `CREATE TABLE IF NOT EXISTS net_worth_snapshots (
           id                      TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
           user_id                 TEXT    NOT NULL,
           snapshot_date           TEXT    NOT NULL,
           base_currency           TEXT    NOT NULL DEFAULT 'ARS' CHECK (base_currency IN ('ARS','USD','EUR')),
           total_assets_cents      INTEGER NOT NULL DEFAULT 0,
           total_liabilities_cents INTEGER NOT NULL DEFAULT 0,
           net_worth_cents         INTEGER NOT NULL DEFAULT 0,
           usd_rate                REAL,
           eur_rate                REAL,
           created_at              TEXT    NOT NULL DEFAULT (datetime('now')),
           UNIQUE(user_id, snapshot_date, base_currency)
         )`,
      ),
      db.prepare(
        "CREATE INDEX IF NOT EXISTS idx_net_worth_snapshots_user ON net_worth_snapshots(user_id, snapshot_date DESC)",
      ),
      db.prepare(
        "CREATE INDEX IF NOT EXISTS idx_transactions_account_date ON transactions(account_id, date DESC)",
      ),
      db.prepare(
        "CREATE INDEX IF NOT EXISTS idx_transactions_to_account ON transactions(to_account_id)",
      ),
      db.prepare(
        "CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id)",
      ),
      db.prepare(
        "CREATE INDEX IF NOT EXISTS idx_transactions_installment ON transactions(installment_id)",
      ),
      db.prepare(
        "CREATE INDEX IF NOT EXISTS idx_recurring_due_active ON recurring_expenses(is_active, is_variable, due_date)",
      ),
      db.prepare(
        `CREATE TABLE IF NOT EXISTS app_error_logs (
           id             TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
           user_id        TEXT    NOT NULL,
           user_email     TEXT,
           screen_name    TEXT    NOT NULL,
           error_message  TEXT    NOT NULL,
           error_stack    TEXT,
           severity       TEXT    NOT NULL DEFAULT 'error' CHECK (severity IN ('error','warning','fatal')),
           platform       TEXT    NOT NULL DEFAULT 'unknown',
           app_version    TEXT,
           metadata       TEXT,
           resolved       INTEGER NOT NULL DEFAULT 0,
           resolved_at    TEXT,
           occurred_at    TEXT    NOT NULL DEFAULT (datetime('now')),
           created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
         )`,
      ),
      db.prepare(
        "CREATE INDEX IF NOT EXISTS idx_app_error_logs_user ON app_error_logs(user_id, occurred_at DESC)",
      ),
      db.prepare(
        "CREATE INDEX IF NOT EXISTS idx_app_error_logs_screen ON app_error_logs(screen_name, occurred_at DESC)",
      ),
    ]);
    sharedSchemaInitialized = true;
  } catch {
    // Continuar si el entorno no permite DDL
  }
}

export async function claimLegacyDataIfAny(
  db: D1DatabaseType,
  userId: string,
): Promise<void> {
  await ensureSharedSchema(db);
  if (legacyAlreadyClaimed || userId === "legacy") return;

  const legacyCheck = await db
    .prepare("SELECT id FROM accounts WHERE user_id = 'legacy' LIMIT 1")
    .first();

  if (legacyCheck) {
    await db.batch([
      db
        .prepare("UPDATE accounts SET user_id = ? WHERE user_id = 'legacy'")
        .bind(userId),
      db
        .prepare("UPDATE transactions SET user_id = ? WHERE user_id = 'legacy'")
        .bind(userId),
      db
        .prepare(
          "UPDATE savings_goals SET user_id = ? WHERE user_id = 'legacy'",
        )
        .bind(userId),
    ]);
  }

  legacyAlreadyClaimed = true;
}

