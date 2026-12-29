/**
 * Cloudflare D1 — esquema SQL inicial
 */

-- ── Cuentas ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS accounts (
  id                 TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id            TEXT    NOT NULL DEFAULT 'legacy',
  name               TEXT    NOT NULL,
  type               TEXT    NOT NULL CHECK (type IN ('checking','savings','investment','cash','credit')),
  currency           TEXT    NOT NULL DEFAULT 'ARS' CHECK (currency IN ('ARS','USD','EUR')),
  balance            REAL    NOT NULL DEFAULT 0,
  balance_cents      INTEGER NOT NULL DEFAULT 0,
  color              TEXT    NOT NULL DEFAULT '#e23d28',
  icon               TEXT    NOT NULL DEFAULT 'wallet',
  credit_limit       REAL,
  credit_limit_cents INTEGER,
  closing_day        INTEGER CHECK (closing_day BETWEEN 1 AND 31),
  due_day            INTEGER CHECK (due_day BETWEEN 1 AND 31),
  created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts(user_id);

-- ── Categorías (sistema + personalizadas por usuario) ────────────────────────
-- Para bases existentes: ALTER TABLE categories ADD COLUMN user_id TEXT;
CREATE TABLE IF NOT EXISTS categories (
  id          TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id     TEXT,
  name        TEXT    NOT NULL,
  icon        TEXT    NOT NULL DEFAULT 'tag',
  color       TEXT    NOT NULL DEFAULT '#e23d28',
  type        TEXT    NOT NULL CHECK (type IN ('income','expense','transfer')),
  is_default  INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id, type);

-- ── Categorías por defecto ───────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, icon, color, type, is_default) VALUES
  ('cat-leisure',         'Ocio',              'gamepad-variant',  '#c084fc', 'expense',  1),
  ('cat-services',        'Servicios',         'lightning-bolt',   '#fdb022', 'expense',  1),
  ('cat-studies',         'Estudios',          'school',           '#06aed4', 'expense',  1),
  ('cat-food',            'Comida',            'food-fork-drink',  '#f97066', 'expense',  1),
  ('cat-transport',       'Transporte',        'car',              '#8098f9', 'expense',  1),
  ('cat-health',          'Salud',             'heart-pulse',      '#47cd89', 'expense',  1),
  ('cat-housing',         'Vivienda',          'home',             '#f86a58', 'expense',  1),
  ('cat-other-exp',       'Otros',             'dots-horizontal',  '#68615e', 'expense',  0),
  ('cat-salary',          'Trabajo',           'briefcase',        '#17b26a', 'income',   1),
  ('cat-grant',           'Beca',              'school',           '#06aed4', 'income',   1),
  ('cat-contribution',    'Aporte',            'hand-coin',        '#9e77ed', 'income',   1),
  ('cat-pension',         'Pensión',           'shield-account',   '#8098f9', 'income',   1),
  ('cat-freelance',       'Freelance',         'laptop',           '#e23d28', 'income',   1),
  ('cat-investment',      'Inversión',         'chart-line',       '#47cd89', 'income',   1),
  ('cat-yield',           'Rendimientos',      'trending-up',      '#34d399', 'income',   1),
  ('cat-other-inc',       'Otros',             'cash-plus',        '#68615e', 'income',   0),
  ('cat-transfer',        'Entre cuentas',     'swap-horizontal',  '#9ea4c1', 'transfer', 1),
  ('cat-card-payment',    'Pago de tarjeta',   'credit-card-check','#ec4899', 'transfer', 1),
  ('cat-family-transfer', 'Aporte familiar',   'account-group',    '#9e77ed', 'transfer', 1),
  ('cat-savings',         'Ahorro',            'piggy-bank',       '#17b26a', 'transfer', 1),
  ('cat-balance-adjustment', 'Ajuste de Saldo', 'scale-balance',   '#64748b', 'expense',  1);

-- ── Transacciones ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS transactions (
  id            TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id       TEXT    NOT NULL DEFAULT 'legacy',
  author_name   TEXT,
  account_id    TEXT    NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  category_id   TEXT    NOT NULL REFERENCES categories(id),
  type          TEXT    NOT NULL CHECK (type IN ('income','expense','transfer')),
  amount        REAL    NOT NULL CHECK (amount > 0),
  amount_cents  INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
  currency      TEXT    NOT NULL DEFAULT 'ARS',
  description   TEXT    NOT NULL DEFAULT '',
  note          TEXT,
  date          TEXT    NOT NULL DEFAULT (date('now')),
  to_account_id TEXT    REFERENCES accounts(id),
  to_amount     REAL,
  to_amount_cents INTEGER,
  goal_id       TEXT    REFERENCES savings_goals(id) ON DELETE SET NULL,
  installment_id TEXT,
  installment_number INTEGER,
  installments_total INTEGER,
  statement_id  TEXT,
  idempotency_key TEXT,
  category_name_snapshot TEXT,
  category_icon_snapshot TEXT,
  category_color_snapshot TEXT,
  tags          TEXT,
  receipt_uri   TEXT,
  splits        TEXT,
  edit_history  TEXT,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_user         ON transactions(user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_account      ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_account_date ON transactions(account_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_to_account   ON transactions(to_account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category     ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_installment  ON transactions(installment_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date         ON transactions(date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_type         ON transactions(type);
CREATE INDEX IF NOT EXISTS idx_transactions_goal         ON transactions(goal_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_idempotency ON transactions(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

-- ── Metas de ahorro ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS savings_goals (
  id                   TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id              TEXT    NOT NULL DEFAULT 'legacy',
  name                 TEXT    NOT NULL,
  target_amount        REAL    NOT NULL CHECK (target_amount > 0),
  target_amount_cents  INTEGER NOT NULL DEFAULT 0,
  current_amount       REAL    NOT NULL DEFAULT 0,
  current_amount_cents INTEGER NOT NULL DEFAULT 0,
  currency             TEXT    NOT NULL DEFAULT 'ARS',
  deadline             TEXT,
  icon                 TEXT    NOT NULL DEFAULT 'piggy-bank',
  color                TEXT    NOT NULL DEFAULT '#e23d28',
  status               TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','paused')),
  created_at           TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_goals_user ON savings_goals(user_id);

-- ── Gastos e Ingresos Automáticos / Recurrentes (Tabla especial por usuario) ──
CREATE TABLE IF NOT EXISTS recurring_expenses (
  id             TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id        TEXT    NOT NULL DEFAULT 'legacy',
  type           TEXT    NOT NULL DEFAULT 'expense' CHECK (type IN ('expense','income')),
  account_id     TEXT    NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  category_id    TEXT    NOT NULL DEFAULT 'cat-services' REFERENCES categories(id),
  name           TEXT    NOT NULL,
  amount         REAL    NOT NULL CHECK (amount > 0),
  amount_cents   INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
  currency       TEXT    NOT NULL DEFAULT 'ARS' CHECK (currency IN ('ARS','USD','EUR')),
  due_date       TEXT    NOT NULL DEFAULT (date('now')),
  due_day        INTEGER NOT NULL DEFAULT 1 CHECK (due_day BETWEEN 1 AND 31),
  frequency      TEXT    NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('monthly','yearly','weekly')),
  is_variable    INTEGER NOT NULL DEFAULT 0,
  icon           TEXT    NOT NULL DEFAULT 'calendar-sync',
  color          TEXT    NOT NULL DEFAULT '#e23d28',
  is_active      INTEGER NOT NULL DEFAULT 1,
  last_paid_date TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_recurring_expenses_user ON recurring_expenses(user_id, due_day ASC);
CREATE INDEX IF NOT EXISTS idx_recurring_due_active    ON recurring_expenses(is_active, is_variable, due_date);

-- ── Tarjetas de Crédito: Compras en Cuotas ───────────────────────────────────
CREATE TABLE IF NOT EXISTS credit_card_installments (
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
);

CREATE INDEX IF NOT EXISTS idx_installments_account ON credit_card_installments(account_id, status);
CREATE INDEX IF NOT EXISTS idx_installments_user    ON credit_card_installments(user_id, status);

-- ── Tarjetas de Crédito: Resúmenes de Período ────────────────────────────────
CREATE TABLE IF NOT EXISTS credit_card_statements (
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
);

CREATE INDEX IF NOT EXISTS idx_statements_account ON credit_card_statements(account_id, closing_date DESC);
CREATE INDEX IF NOT EXISTS idx_statements_user    ON credit_card_statements(user_id, status);

-- ── Tarjetas de Crédito: Historial Individual de Pagos de Resumen ────────────
CREATE TABLE IF NOT EXISTS statement_payments (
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
);

CREATE INDEX IF NOT EXISTS idx_statement_payments_stmt ON statement_payments(statement_id, date DESC);

-- ── Presupuestos Mensuales y Semanales por Categoría ──────────────────────────
CREATE TABLE IF NOT EXISTS budgets (
  id           TEXT    PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id      TEXT    NOT NULL DEFAULT 'legacy',
  category_id  TEXT    NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  currency     TEXT    NOT NULL DEFAULT 'ARS' CHECK (currency IN ('ARS','USD','EUR')),
  period       TEXT    NOT NULL DEFAULT 'monthly' CHECK (period IN ('monthly','weekly')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, category_id, currency)
);

CREATE INDEX IF NOT EXISTS idx_budgets_user ON budgets(user_id, currency);

-- ── Patrimonio e Inversiones (Activos, Pasivos e Inversiones) ────────────────
CREATE TABLE IF NOT EXISTS net_worth_items (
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
);

CREATE INDEX IF NOT EXISTS idx_net_worth_items_user ON net_worth_items(user_id, kind);

-- ── Evolución Histórica del Patrimonio (Snapshots multidivisa) ───────────────
CREATE TABLE IF NOT EXISTS net_worth_snapshots (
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
);

CREATE INDEX IF NOT EXISTS idx_net_worth_snapshots_user ON net_worth_snapshots(user_id, snapshot_date DESC);

-- ── Configuración por usuario (hora de aviso para montos variables + tema y color) ────
-- theme: 'light' (por defecto) | 'dark'
-- accent_theme: 'crimson' (por defecto) | 'ocean' | 'emerald' | 'violet' | 'amber' | 'rose'
-- Para bases existentes:
--   ALTER TABLE user_settings ADD COLUMN theme TEXT NOT NULL DEFAULT 'light';
--   ALTER TABLE user_settings ADD COLUMN accent_theme TEXT NOT NULL DEFAULT 'crimson';
CREATE TABLE IF NOT EXISTS user_settings (
  user_id        TEXT PRIMARY KEY,
  reminder_time  TEXT NOT NULL DEFAULT '09:00',
  theme          TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
  accent_theme   TEXT NOT NULL DEFAULT 'crimson' CHECK (accent_theme IN ('crimson', 'ocean', 'emerald', 'violet', 'amber', 'rose')),
  base_currency  TEXT NOT NULL DEFAULT 'ARS' CHECK (base_currency IN ('ARS', 'USD', 'EUR')),
  simulator_data TEXT,
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ── Cuentas y Metas Compartidas (Miembros, Invitaciones y Auditoría) ──────────
CREATE TABLE IF NOT EXISTS shared_members (
  id            TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  resource_type TEXT NOT NULL CHECK (resource_type IN ('account', 'goal')),
  resource_id   TEXT NOT NULL,
  owner_id      TEXT NOT NULL,
  user_id       TEXT NOT NULL,
  display_name  TEXT NOT NULL DEFAULT 'Usuario',
  role          TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'editor', 'viewer')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(resource_type, resource_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_shared_members_user     ON shared_members(user_id, resource_type);
CREATE INDEX IF NOT EXISTS idx_shared_members_resource ON shared_members(resource_type, resource_id);

CREATE TABLE IF NOT EXISTS share_invites (
  code          TEXT PRIMARY KEY,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('account', 'goal')),
  resource_id   TEXT NOT NULL,
  owner_id      TEXT NOT NULL,
  owner_name    TEXT NOT NULL DEFAULT 'Propietario',
  role          TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('editor', 'viewer')),
  expires_at    TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_share_invites_resource ON share_invites(resource_type, resource_id);

CREATE TABLE IF NOT EXISTS shared_audit_logs (
  id            TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  resource_type TEXT NOT NULL CHECK (resource_type IN ('account', 'goal')),
  resource_id   TEXT NOT NULL,
  user_id       TEXT NOT NULL,
  user_name     TEXT NOT NULL DEFAULT 'Usuario',
  action        TEXT NOT NULL,
  detail        TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_shared_audit_resource ON shared_audit_logs(resource_type, resource_id, created_at DESC);

-- ── Metadatos de Versión de Esquema (optimiza cold-start del Worker) ─────────
CREATE TABLE IF NOT EXISTS schema_meta (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ── Cuenta técnica del sistema para ingresos directos a metas ─────────────────
INSERT OR IGNORE INTO accounts (id, user_id, name, type, currency, balance, color, icon)
VALUES ('direct-goal', 'system', 'Ingreso directo a meta', 'savings', 'ARS', 0, '#17b26a', 'piggy-bank');

-- ── Triggers: actualizar balance en cuentas y metas (con soporte para centavos enteros, multi-moneda y recursos compartidos) ──

-- 1. Al insertar transacción
DROP TRIGGER IF EXISTS update_balance_after_insert;
CREATE TRIGGER IF NOT EXISTS update_balance_after_insert
AFTER INSERT ON transactions
BEGIN
  -- Actualiza balance en cuenta origen (ignorando ingresos directos a metas)
  UPDATE accounts
  SET    balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + CASE
                           WHEN NEW.type = 'income'   THEN COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           WHEN NEW.type = 'expense'  THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           WHEN NEW.type = 'transfer' THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           ELSE 0
                         END,
         balance       = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + CASE
                           WHEN NEW.type = 'income'   THEN COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           WHEN NEW.type = 'expense'  THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           WHEN NEW.type = 'transfer' THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           ELSE 0
                         END) / 100.0,
         updated_at    = datetime('now')
  WHERE  id = NEW.account_id
    AND  id != 'direct-goal';

  -- Si es transferencia, acredita en la cuenta destino (usando to_amount_cents si hubo conversión de moneda)
  UPDATE accounts
  SET    balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER)),
         balance       = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))) / 100.0,
         updated_at    = datetime('now')
  WHERE  id = NEW.to_account_id
    AND  NEW.to_account_id IS NOT NULL
    AND  NEW.type = 'transfer';

  -- Si está vinculada a una meta de ahorro (usando to_amount_cents si hubo conversión de moneda):
  UPDATE savings_goals
  SET    current_amount_cents = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                                  WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  ELSE 0
                                END),
         current_amount       = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                                  WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  ELSE 0
                                END) / 100.0,
         status               = CASE
                                  WHEN status = 'paused' THEN 'paused'
                                  WHEN (COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                                    WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                    WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                    WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                    ELSE 0
                                  END) >= COALESCE(target_amount_cents, CAST(ROUND(target_amount * 100) AS INTEGER)) THEN 'completed'
                                  ELSE 'active'
                                END,
         updated_at           = datetime('now')
  WHERE  id = NEW.goal_id
    AND  NEW.goal_id IS NOT NULL;
END;

-- 2. Al eliminar transacción (reversión de saldos independiente de cambios futuros en shared_members)
DROP TRIGGER IF EXISTS update_balance_after_delete;
CREATE TRIGGER IF NOT EXISTS update_balance_after_delete
AFTER DELETE ON transactions
BEGIN
  -- Revierte el impacto en la cuenta origen
  UPDATE accounts
  SET    balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - CASE
                           WHEN OLD.type = 'income'   THEN COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           WHEN OLD.type = 'expense'  THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           WHEN OLD.type = 'transfer' THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           ELSE 0
                         END,
         balance       = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - CASE
                           WHEN OLD.type = 'income'   THEN COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           WHEN OLD.type = 'expense'  THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           WHEN OLD.type = 'transfer' THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           ELSE 0
                         END) / 100.0,
         updated_at    = datetime('now')
  WHERE  id = OLD.account_id
    AND  id != 'direct-goal';

  -- Si era transferencia, descuenta de la cuenta destino
  UPDATE accounts
  SET    balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER)),
         balance       = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))) / 100.0,
         updated_at    = datetime('now')
  WHERE  id = OLD.to_account_id
    AND  OLD.to_account_id IS NOT NULL
    AND  OLD.type = 'transfer';

  -- Si estaba vinculada a una meta, revierte el impacto en la meta
  UPDATE savings_goals
  SET    current_amount_cents = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                                  WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  ELSE 0
                                END),
         current_amount       = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                                  WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  ELSE 0
                                END) / 100.0,
         status               = CASE
                                  WHEN status = 'paused' THEN 'paused'
                                  WHEN (COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                                    WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                    WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                    WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                    ELSE 0
                                  END) >= COALESCE(target_amount_cents, CAST(ROUND(target_amount * 100) AS INTEGER)) THEN 'completed'
                                  ELSE 'active'
                                END,
         updated_at           = datetime('now')
  WHERE  id = OLD.goal_id
    AND  OLD.goal_id IS NOT NULL;
END;

-- 3. Al actualizar transacción
DROP TRIGGER IF EXISTS update_balance_after_update;
CREATE TRIGGER IF NOT EXISTS update_balance_after_update
AFTER UPDATE ON transactions
BEGIN
  -- Revertir valores antiguos (OLD)
  UPDATE accounts
  SET    balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - CASE
                           WHEN OLD.type = 'income'   THEN COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           WHEN OLD.type = 'expense'  THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           WHEN OLD.type = 'transfer' THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           ELSE 0
                         END,
         balance       = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - CASE
                           WHEN OLD.type = 'income'   THEN COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           WHEN OLD.type = 'expense'  THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           WHEN OLD.type = 'transfer' THEN -COALESCE(OLD.amount_cents, CAST(ROUND(OLD.amount * 100) AS INTEGER))
                           ELSE 0
                         END) / 100.0,
         updated_at    = datetime('now')
  WHERE  id = OLD.account_id
    AND  id != 'direct-goal';

  UPDATE accounts
  SET    balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER)),
         balance       = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) - COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))) / 100.0,
         updated_at    = datetime('now')
  WHERE  id = OLD.to_account_id
    AND  OLD.to_account_id IS NOT NULL
    AND  OLD.type = 'transfer';

  UPDATE savings_goals
  SET    current_amount_cents = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                                  WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  ELSE 0
                                END),
         current_amount       = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                                  WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                  ELSE 0
                                END) / 100.0,
         status               = CASE
                                  WHEN status = 'paused' THEN 'paused'
                                  WHEN (COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) - CASE
                                    WHEN OLD.type IN ('expense', 'transfer') THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                    WHEN OLD.type = 'income' AND OLD.category_id != 'cat-savings' THEN COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                    WHEN OLD.type = 'income' AND OLD.category_id = 'cat-savings' THEN -COALESCE(OLD.to_amount_cents, OLD.amount_cents, CAST(ROUND(COALESCE(OLD.to_amount, OLD.amount) * 100) AS INTEGER))
                                    ELSE 0
                                  END) >= COALESCE(target_amount_cents, CAST(ROUND(target_amount * 100) AS INTEGER)) THEN 'completed'
                                  ELSE 'active'
                                END,
         updated_at           = datetime('now')
  WHERE  id = OLD.goal_id
    AND  OLD.goal_id IS NOT NULL;

  -- Aplicar nuevos valores (NEW)
  UPDATE accounts
  SET    balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + CASE
                           WHEN NEW.type = 'income'   THEN COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           WHEN NEW.type = 'expense'  THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           WHEN NEW.type = 'transfer' THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           ELSE 0
                         END,
         balance       = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + CASE
                           WHEN NEW.type = 'income'   THEN COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           WHEN NEW.type = 'expense'  THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           WHEN NEW.type = 'transfer' THEN -COALESCE(NEW.amount_cents, CAST(ROUND(NEW.amount * 100) AS INTEGER))
                           ELSE 0
                         END) / 100.0,
         updated_at    = datetime('now')
  WHERE  id = NEW.account_id
    AND  id != 'direct-goal';

  UPDATE accounts
  SET    balance_cents = COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER)),
         balance       = (COALESCE(balance_cents, CAST(ROUND(balance * 100) AS INTEGER)) + COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))) / 100.0,
         updated_at    = datetime('now')
  WHERE  id = NEW.to_account_id
    AND  NEW.to_account_id IS NOT NULL
    AND  NEW.type = 'transfer';

  UPDATE savings_goals
  SET    current_amount_cents = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                                  WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  ELSE 0
                                END),
         current_amount       = MAX(0, COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                                  WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                  ELSE 0
                                END) / 100.0,
         status               = CASE
                                  WHEN status = 'paused' THEN 'paused'
                                  WHEN (COALESCE(current_amount_cents, CAST(ROUND(current_amount * 100) AS INTEGER)) + CASE
                                    WHEN NEW.type IN ('expense', 'transfer') THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                    WHEN NEW.type = 'income' AND NEW.category_id != 'cat-savings' THEN COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                    WHEN NEW.type = 'income' AND NEW.category_id = 'cat-savings' THEN -COALESCE(NEW.to_amount_cents, NEW.amount_cents, CAST(ROUND(COALESCE(NEW.to_amount, NEW.amount) * 100) AS INTEGER))
                                    ELSE 0
                                  END) >= COALESCE(target_amount_cents, CAST(ROUND(target_amount * 100) AS INTEGER)) THEN 'completed'
                                  ELSE 'active'
                                END,
         updated_at           = datetime('now')
  WHERE  id = NEW.goal_id
    AND  NEW.goal_id IS NOT NULL;
END;

-- ── Registro de errores de la app por usuario, fecha y pantalla ──────────────
CREATE TABLE IF NOT EXISTS app_error_logs (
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
);

CREATE INDEX IF NOT EXISTS idx_app_error_logs_user   ON app_error_logs(user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_error_logs_screen ON app_error_logs(screen_name, occurred_at DESC);

