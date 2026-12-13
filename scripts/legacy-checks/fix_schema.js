/**
 * 一次性修复脚本：把数据库结构与代码 schema 完全对齐
 * 背景：chase/agent 表是早期旧版结构（空表），需要按 sql/011 重建
 * 用法：node fix_schema.js
 */
const { Pool } = require("pg");
const pool = new Pool({
  connectionString: "postgresql://cnx:cnx_dev_2026@127.0.0.1:5432/cnx_prod",
});

const SQL = `
BEGIN;

-- 1) 删掉旧结构的空表
DROP TABLE IF EXISTS chase_plans;
DROP TABLE IF EXISTS chase_plan_items;
DROP TABLE IF EXISTS agent_profiles;
DROP TABLE IF EXISTS agent_rebates;
DROP TABLE IF EXISTS fund_holds;

-- 2) users：011 需要的推广关系列
ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by INTEGER;
CREATE INDEX IF NOT EXISTS users_referred_idx ON users (referred_by);

-- 3) ledger_entries：幂等键
ALTER TABLE ledger_entries ADD COLUMN IF NOT EXISTS idem_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS ledger_idem_uq ON ledger_entries (idem_key);
CREATE INDEX IF NOT EXISTS ledger_type_idx ON ledger_entries (type);

-- 4) rounds：结果来源列（schema.ts 的 result_source 需要）
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS result_source TEXT;

-- 5) fund_holds：代码 schema.ts 期望的完整结构
CREATE TABLE fund_holds (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  ref_id TEXT NOT NULL DEFAULT '',
  amount BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'held',
  idem_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX fund_holds_idem_uq ON fund_holds (idem_key);
CREATE INDEX fund_holds_user_idx ON fund_holds (user_id, status);
ALTER TABLE fund_holds ADD CONSTRAINT fund_holds_amount_ck CHECK (amount > 0);

-- 6) 按 sql/011 重建 chase/agent 表
CREATE TABLE chase_plans (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  period_type TEXT NOT NULL DEFAULT '5m',
  side TEXT NOT NULL,
  base_amount BIGINT NOT NULL,
  multiplier_policy TEXT NOT NULL DEFAULT 'flat',
  total_periods INTEGER NOT NULL,
  executed_periods INTEGER NOT NULL DEFAULT 0,
  stop_on_win BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'active',
  last_round_id INTEGER,
  stop_reason TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);
CREATE INDEX chase_plans_run_idx ON chase_plans (status, period_type, id);
CREATE INDEX chase_plans_user_idx ON chase_plans (user_id, status);
ALTER TABLE chase_plans ADD CONSTRAINT chase_plans_total_periods_ck CHECK (total_periods BETWEEN 1 AND 200);
ALTER TABLE chase_plans ADD CONSTRAINT chase_plans_base_amount_ck CHECK (base_amount > 0);

CREATE TABLE chase_plan_items (
  id SERIAL PRIMARY KEY,
  plan_id INTEGER NOT NULL REFERENCES chase_plans(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  round_id INTEGER,
  bet_id INTEGER,
  amount BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX chase_items_plan_seq_uq ON chase_plan_items (plan_id, seq);
CREATE INDEX chase_items_round_idx ON chase_plan_items (round_id);

CREATE TABLE agent_profiles (
  user_id INTEGER PRIMARY KEY,
  agent_code TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'bronze',
  rebate_rate_bp INTEGER NOT NULL DEFAULT 30,
  parent_user_id INTEGER,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX agent_profiles_code_uq ON agent_profiles (agent_code);
ALTER TABLE agent_profiles ADD CONSTRAINT agent_profiles_rate_ck CHECK (rebate_rate_bp BETWEEN 0 AND 500);

CREATE TABLE agent_rebates (
  id SERIAL PRIMARY KEY,
  agent_user_id INTEGER NOT NULL,
  from_user_id INTEGER NOT NULL,
  round_id INTEGER NOT NULL,
  bet_id INTEGER NOT NULL,
  base_amount BIGINT NOT NULL,
  rate_bp INTEGER NOT NULL,
  amount BIGINT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  idem_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX agent_rebates_idem_uq ON agent_rebates (idem_key);
CREATE UNIQUE INDEX agent_rebates_bet_uq ON agent_rebates (round_id, bet_id);
CREATE INDEX agent_rebates_agent_idx ON agent_rebates (agent_user_id, created_at DESC);

-- 7) 对账视图
CREATE OR REPLACE VIEW v_ledger_reconcile AS
SELECT a.user_id,
       a.balance,
       COALESCE(SUM(l.amount), 0)::BIGINT AS ledger_sum,
       a.balance - COALESCE(SUM(l.amount), 0)::BIGINT AS drift,
       COUNT(l.id)::INT AS entries
FROM accounts a
LEFT JOIN ledger_entries l ON l.user_id = a.user_id
GROUP BY a.user_id, a.balance;

CREATE OR REPLACE VIEW v_hold_reconcile AS
SELECT a.user_id,
       a.frozen,
       COALESCE(SUM(h.amount) FILTER (WHERE h.status = 'held'), 0)::BIGINT AS held_sum,
       a.frozen - COALESCE(SUM(h.amount) FILTER (WHERE h.status = 'held'), 0)::BIGINT AS drift
FROM accounts a
LEFT JOIN fund_holds h ON h.user_id = a.user_id
GROUP BY a.user_id, a.frozen;

CREATE OR REPLACE VIEW v_rebate_reconcile AS
SELECT r.id AS round_id,
       r.code AS round_code,
       COALESCE(SUM(ar.base_amount), 0)::BIGINT AS rebate_base,
       COALESCE(SUM(ar.amount), 0)::BIGINT AS rebate_paid,
       r.rake_amount
FROM rounds r
LEFT JOIN agent_rebates ar ON ar.round_id = r.id
GROUP BY r.id, r.code, r.rake_amount;

COMMIT;
`;

(async () => {
  const client = await pool.connect();
  try {
    await client.query(SQL);
    console.log("[OK] schema aligned");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    console.log("[FAIL] " + e.message);
    process.exitCode = 1;
  } finally {
    client.release();
  }
  await pool.end();
})();
