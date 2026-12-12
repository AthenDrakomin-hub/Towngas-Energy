-- ============================================================
-- 边界补全：追号（订单源）/ 代理返点（收益分配）/ 资金冻结 / 账本幂等
-- 对应文档：docs/RoundEngine-Ledger-Gamification-边界契约.md
-- 执行：psql -U cnx -d cnx_prod -f sql/011_chase_agent_ledger.sql
-- 设计要点：
--   1) 追号不是第二条下注通道：chase_plans 只是"订单源"，
--      真正写 bets / accounts 的仍然只有 RoundEngine.placeBet → Ledger.postLedger
--   2) 幂等三把锁：(plan_id, seq) 唯一、(round_id, bet_id) 唯一、ledger_entries.idem_key 唯一
--   3) 代理返点只做"从 5% 服务费里再分配"，不向用户额外抽水，不改用户负期望
--   4) accounts.frozen 以往只有一个数字、无凭据；fund_holds 给冻结"上账"
-- 全部语句幂等，可重复执行。
-- ============================================================

-- ===== 零、前置：用户归属关系 + 账本幂等键 =====

-- 推广关系（返点的唯一来源；禁止跨级直取，只认直接上级）
ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by INTEGER;
CREATE INDEX IF NOT EXISTS users_referred_idx ON users (referred_by);

-- 流水幂等键：同一业务事件只允许入账一次（PG 唯一索引对 NULL 不生效，历史流水无需回填）
ALTER TABLE ledger_entries ADD COLUMN IF NOT EXISTS idem_key TEXT;
DROP INDEX IF EXISTS ledger_idem_uq;
CREATE UNIQUE INDEX ledger_idem_uq ON ledger_entries (idem_key);
CREATE INDEX IF NOT EXISTS ledger_type_idx ON ledger_entries (type);


-- ===== 一、追号计划（订单源） =====

CREATE TABLE IF NOT EXISTS chase_plans (
  id                 SERIAL PRIMARY KEY,
  user_id            INTEGER NOT NULL,
  period_type        TEXT NOT NULL DEFAULT '5m',        -- 1m/5m/10m/15m/30m，追号不跨周期类型
  side               TEXT NOT NULL,                     -- up / down，全程固定方向（改方向=新计划）
  base_amount        BIGINT NOT NULL,                   -- 首期份额
  multiplier_policy  TEXT NOT NULL DEFAULT 'flat',       -- flat 平投 / martingale 翻倍 / fibonacci 斐波那契
  total_periods      INTEGER NOT NULL,                  -- 计划期数 1..200
  executed_periods   INTEGER NOT NULL DEFAULT 0,        -- 已执行期数
  stop_on_win        BOOLEAN NOT NULL DEFAULT TRUE,     -- 中奖即停
  status             TEXT NOT NULL DEFAULT 'active',     -- active/paused/won_stop/completed/stopped/failed
  last_round_id      INTEGER,                           -- 最近一次落注的周期（防同周期重复执行）
  stop_reason        TEXT,
  note               TEXT NOT NULL DEFAULT '',
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at        TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS chase_plans_run_idx ON chase_plans (status, period_type, id);
CREATE INDEX IF NOT EXISTS chase_plans_user_idx ON chase_plans (user_id, status);
ALTER TABLE chase_plans DROP CONSTRAINT IF EXISTS chase_plans_total_periods_ck;
ALTER TABLE chase_plans ADD CONSTRAINT chase_plans_total_periods_ck CHECK (total_periods BETWEEN 1 AND 200);
ALTER TABLE chase_plans DROP CONSTRAINT IF EXISTS chase_plans_base_amount_ck;
ALTER TABLE chase_plans ADD CONSTRAINT chase_plans_base_amount_ck CHECK (base_amount > 0);

-- 追号明细：每一期一行，(plan_id, seq) 唯一 = 第 N 期只可能落注一次
CREATE TABLE IF NOT EXISTS chase_plan_items (
  id          SERIAL PRIMARY KEY,
  plan_id     INTEGER NOT NULL REFERENCES chase_plans(id) ON DELETE CASCADE,
  seq         INTEGER NOT NULL,                          -- 第几期，从 1 开始
  round_id    INTEGER,                                   -- 落到哪个周期
  bet_id      INTEGER,                                   -- 生成的注单（回到 bets，唯一真相）
  amount      BIGINT NOT NULL DEFAULT 0,
  status      TEXT NOT NULL DEFAULT 'pending',           -- pending/placed/skipped/failed
  reason      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS chase_items_plan_seq_uq ON chase_plan_items (plan_id, seq);
CREATE INDEX IF NOT EXISTS chase_items_round_idx ON chase_plan_items (round_id);


-- ===== 二、代理（推广节点）与返点 =====

CREATE TABLE IF NOT EXISTS agent_profiles (
  user_id         INTEGER PRIMARY KEY,
  agent_code      TEXT NOT NULL,
  tier            TEXT NOT NULL DEFAULT 'bronze',         -- bronze/silver/gold/partner
  rebate_rate_bp  INTEGER NOT NULL DEFAULT 30,            -- 万分位：30 = 0.30%
  parent_user_id  INTEGER,                                -- 二级推广（仅记账用，P1 才结算）
  status          TEXT NOT NULL DEFAULT 'active',         -- active/suspended
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS agent_profiles_code_uq ON agent_profiles (agent_code);
ALTER TABLE agent_profiles DROP CONSTRAINT IF EXISTS agent_profiles_rate_ck;
ALTER TABLE agent_profiles ADD CONSTRAINT agent_profiles_rate_ck CHECK (rebate_rate_bp BETWEEN 0 AND 500);

-- 返点流水：只增不改，(round_id, bet_id) 唯一 = 一张注单只返一次
CREATE TABLE IF NOT EXISTS agent_rebates (
  id            SERIAL PRIMARY KEY,
  agent_user_id INTEGER NOT NULL,
  from_user_id  INTEGER NOT NULL,
  round_id      INTEGER NOT NULL,
  bet_id        INTEGER NOT NULL,
  base_amount   BIGINT NOT NULL,                          -- 注单金额
  rate_bp       INTEGER NOT NULL,                         -- 结算时点的费率快照
  amount        BIGINT NOT NULL,                          -- 实际返点（向下取整）
  level         INTEGER NOT NULL DEFAULT 1,
  idem_key      TEXT NOT NULL,                            -- rebate:{roundId}:{betId}
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS agent_rebates_idem_uq ON agent_rebates (idem_key);
CREATE UNIQUE INDEX IF NOT EXISTS agent_rebates_bet_uq ON agent_rebates (round_id, bet_id);
CREATE INDEX IF NOT EXISTS agent_rebates_agent_idx ON agent_rebates (agent_user_id, created_at DESC);


-- ===== 三、资金冻结凭据 =====

CREATE TABLE IF NOT EXISTS fund_holds (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL,
  kind        TEXT NOT NULL,                              -- withdraw 提现 / chase 追号预留 / lock 风控锁定
  ref_id      TEXT NOT NULL DEFAULT '',                   -- 关联业务主键，如 withdraw:123
  amount      BIGINT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'held',               -- held/released/captured
  idem_key    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at  TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS fund_holds_idem_uq ON fund_holds (idem_key);
CREATE INDEX IF NOT EXISTS fund_holds_user_idx ON fund_holds (user_id, status);
ALTER TABLE fund_holds DROP CONSTRAINT IF EXISTS fund_holds_amount_ck;
ALTER TABLE fund_holds ADD CONSTRAINT fund_holds_amount_ck CHECK (amount > 0);


-- ===== 四、对账视图（供管理端 / 巡检脚本用） =====

-- 账户一致性：accounts.balance 必须等于流水求和（发现漂移立刻报警）
CREATE OR REPLACE VIEW v_ledger_reconcile AS
SELECT a.user_id,
       a.balance,
       COALESCE(SUM(l.amount), 0)::BIGINT AS ledger_sum,
       a.balance - COALESCE(SUM(l.amount), 0)::BIGINT AS drift,
       COUNT(l.id)::INT AS entries
FROM accounts a
LEFT JOIN ledger_entries l ON l.user_id = a.user_id
GROUP BY a.user_id, a.balance;

-- 冻结凭据与 accounts.frozen 必须相等（提现/追号漏释放的兜底检查）
CREATE OR REPLACE VIEW v_hold_reconcile AS
SELECT a.user_id,
       a.frozen,
       COALESCE(SUM(h.amount) FILTER (WHERE h.status = 'held'), 0)::BIGINT AS held_sum,
       a.frozen - COALESCE(SUM(h.amount) FILTER (WHERE h.status = 'held'), 0)::BIGINT AS drift
FROM accounts a
LEFT JOIN fund_holds h ON h.user_id = a.user_id
GROUP BY a.user_id, a.frozen;

-- 返点对账：某周期应收返点总额 vs 实付流水
CREATE OR REPLACE VIEW v_rebate_reconcile AS
SELECT r.id            AS round_id,
       r.code          AS round_code,
       COALESCE(SUM(ar.base_amount), 0)::BIGINT AS rebate_base,
       COALESCE(SUM(ar.amount), 0)::BIGINT      AS rebate_paid,
       r.rake_amount
FROM rounds r
LEFT JOIN agent_rebates ar ON ar.round_id = r.id
GROUP BY r.id, r.code, r.rake_amount;


-- ===== 五、回填与验收查询（执行后手动跑一遍） =====
-- 1) 账本漂移（应为 0 行）
--    SELECT * FROM v_ledger_reconcile WHERE drift <> 0;
-- 2) 冻结漂移（应为 0 行）
--    SELECT * FROM v_hold_reconcile WHERE drift <> 0;
-- 3) 返点不得超过该周期服务费（reconcile 里 rebate_paid 应 <= rake_amount）
--    SELECT * FROM v_rebate_reconcile WHERE rebate_paid > rake_amount;
