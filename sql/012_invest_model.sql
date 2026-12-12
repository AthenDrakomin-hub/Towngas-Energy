-- ============================================================
-- 投资模式 v2：快频玩法矩阵 + 托管跟投（EMC 式长周期层）
-- 对应代码：src/lib/plays.ts / src/lib/hosting.ts / src/lib/invest.ts
-- 执行：psql -U cnx -d cnx_prod -f sql/012_invest_model.sql
--
-- 设计要点：
--   1) 一条 car[10] 指数派生 5 种玩法，口径统一在 plays.ts，不在各处重复实现
--   2) direction 用「相对上一期」涨跌，不再用「末位奇偶+和值奇偶」——
--      后者在 car 为 1..10 全排列时和值恒为 55(奇)，结构上永远产不出「看空」
--   3) 固定赔率玩法由平台做庄，单期单玩法赔付封顶（总投注×1.0），杜绝穿仓
--   4) 托管是月级产品：认购→月度节能分成→到期还本，全部走 ledger 幂等键
--   5) bets.idem_key 唯一索引 = 落注幂等的物理保证（追号/重试/多实例都挡得住）
-- ============================================================

-- ===== 一、bets：玩法维度扩展（向后兼容，老注单 play_type='legacy'） =====

ALTER TABLE bets ADD COLUMN IF NOT EXISTS play_type TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE bets ADD COLUMN IF NOT EXISTS play_key  TEXT;
ALTER TABLE bets ADD COLUMN IF NOT EXISTS odds_mode TEXT NOT NULL DEFAULT 'pari';
ALTER TABLE bets ADD COLUMN IF NOT EXISTS odds      REAL NOT NULL DEFAULT 0;
ALTER TABLE bets ADD COLUMN IF NOT EXISTS idem_key  TEXT;

CREATE INDEX IF NOT EXISTS bets_round_play_idx ON bets (round_id, play_type);
CREATE UNIQUE INDEX IF NOT EXISTS bets_idem_uq ON bets (idem_key);

-- 老注单补齐 play_key（历史都是 up/down 二元盘）
UPDATE bets SET play_key = side WHERE play_key IS NULL;

-- ===== 二、rounds：本期各玩法口径快照（审计 + 前端回显） =====

ALTER TABLE rounds ADD COLUMN IF NOT EXISTS play_results JSONB;

-- ===== 三、托管跟投 =====

-- 托管项目（园区节能改造标的）
CREATE TABLE IF NOT EXISTS hosting_products (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  site_name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  baseline_kwh_month BIGINT NOT NULL,
  target_rate_bp INTEGER NOT NULL,
  investor_share_bp INTEGER NOT NULL,
  unit_price_fen INTEGER NOT NULL DEFAULT 65,
  hdd_ref INTEGER NOT NULL DEFAULT 0,
  cdd_ref INTEGER NOT NULL DEFAULT 0,
  alpha REAL NOT NULL DEFAULT 0.55,
  beta REAL NOT NULL DEFAULT 0.35,
  term_days INTEGER NOT NULL DEFAULT 90,
  min_amount BIGINT NOT NULL DEFAULT 10000,
  total_quota BIGINT NOT NULL,
  raised BIGINT NOT NULL DEFAULT 0,
  risk_level TEXT NOT NULL DEFAULT 'mid',
  status TEXT NOT NULL DEFAULT 'funding',
  start_at TIMESTAMPTZ,
  end_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT hosting_target_rate_chk CHECK (target_rate_bp BETWEEN 0 AND 10000),
  CONSTRAINT hosting_share_chk CHECK (investor_share_bp BETWEEN 0 AND 10000),
  CONSTRAINT hosting_quota_chk CHECK (raised >= 0 AND raised <= total_quota)
);
CREATE UNIQUE INDEX IF NOT EXISTS hosting_products_code_uq ON hosting_products (code);
CREATE INDEX IF NOT EXISTS hosting_products_status_idx ON hosting_products (status, id);

-- 认购份额：idem_key 唯一 = 同一笔认购不会被记两次
CREATE TABLE IF NOT EXISTS hosting_subscriptions (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  amount BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  locked_until TIMESTAMPTZ NOT NULL,
  idem_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT hosting_sub_amount_chk CHECK (amount > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS hosting_subs_idem_uq ON hosting_subscriptions (idem_key);
CREATE INDEX IF NOT EXISTS hosting_subs_user_idx ON hosting_subscriptions (user_id, status);
CREATE INDEX IF NOT EXISTS hosting_subs_product_idx ON hosting_subscriptions (product_id, status);

-- 月度考核期：(product_id, period_key) 唯一 = 结算重算幂等
CREATE TABLE IF NOT EXISTS hosting_periods (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL,
  period_key TEXT NOT NULL,
  baseline_kwh BIGINT NOT NULL,
  actual_kwh BIGINT NOT NULL,
  saving_kwh BIGINT NOT NULL,
  saving_rate_bp INTEGER NOT NULL,
  unit_price_fen INTEGER NOT NULL,
  saving_amount BIGINT NOT NULL,
  investor_pool BIGINT NOT NULL,
  platform_share BIGINT NOT NULL,
  kpi_factor_bp INTEGER NOT NULL DEFAULT 10000,
  kpi_tier TEXT NOT NULL DEFAULT 'met',
  payout_count INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'derived',
  status TEXT NOT NULL DEFAULT 'pending',
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT hosting_period_key_chk CHECK (period_key ~ '^[0-9]{4}-[0-9]{2}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS hosting_periods_uq ON hosting_periods (product_id, period_key);

-- 分红流水：只增不改
CREATE TABLE IF NOT EXISTS hosting_payouts (
  id SERIAL PRIMARY KEY,
  period_id INTEGER NOT NULL,
  subscription_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  amount BIGINT NOT NULL,
  idem_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT hosting_payout_amount_chk CHECK (amount >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS hosting_payouts_idem_uq ON hosting_payouts (idem_key);
CREATE INDEX IF NOT EXISTS hosting_payouts_user_idx ON hosting_payouts (user_id, created_at);

-- ===== 四、对账视图 =====

-- 托管资金对账：认购总额 vs 已发分红 vs 已还本
CREATE OR REPLACE VIEW v_hosting_reconcile AS
SELECT
  p.id                                                        AS product_id,
  p.code,
  p.name,
  p.total_quota,
  p.raised,
  COALESCE(s.subs_amount, 0)                                  AS subscribed_amount,
  COALESCE(s.active_amount, 0)                                AS principal_outstanding,
  COALESCE(y.total_payout, 0)                                 AS yield_paid,
  COALESCE(lp.total_principal, 0)                             AS principal_returned,
  COALESCE(pp.saving_amount, 0)                               AS saving_amount_total,
  COALESCE(pp.investor_pool, 0)                               AS investor_pool_total
FROM hosting_products p
LEFT JOIN (
  SELECT product_id,
         SUM(amount) AS subs_amount,
         SUM(CASE WHEN status = 'active' THEN amount ELSE 0 END) AS active_amount
  FROM hosting_subscriptions GROUP BY product_id
) s ON s.product_id = p.id
LEFT JOIN (
  SELECT hp.product_id, SUM(hpay.amount) AS total_payout
  FROM hosting_payouts hpay
  JOIN hosting_periods hp ON hp.id = hpay.period_id
  GROUP BY hp.product_id
) y ON y.product_id = p.id
LEFT JOIN (
  SELECT product_id, SUM(amount) AS total_principal
  FROM hosting_subscriptions WHERE status = 'matured' GROUP BY product_id
) lp ON lp.product_id = p.id
LEFT JOIN (
  SELECT product_id, SUM(saving_amount) AS saving_amount, SUM(investor_pool) AS investor_pool
  FROM hosting_periods GROUP BY product_id
) pp ON pp.product_id = p.id;

-- 玩法快照对账：每期每种玩法的投注额、赔付额、平台净额（应恒等于平台净额≥0 的 fixed 玩法）
CREATE OR REPLACE VIEW v_play_settlement AS
SELECT
  b.round_id,
  b.play_type,
  COUNT(*)                                  AS bet_count,
  SUM(b.amount)                             AS stake_total,
  SUM(b.payout)                             AS payout_total,
  SUM(b.amount) - SUM(b.payout)             AS net_total,
  COUNT(*) FILTER (WHERE b.status = 'won')  AS won_count,
  COUNT(*) FILTER (WHERE b.status = 'lost') AS lost_count,
  COUNT(*) FILTER (WHERE b.status = 'refunded') AS refunded_count
FROM bets b
WHERE b.play_type <> 'legacy'
GROUP BY b.round_id, b.play_type;

-- ===== 五、演示数据（幂等：code 唯一，重复执行不新增） =====

INSERT INTO hosting_products
  (code, name, site_name, tagline, baseline_kwh_month, target_rate_bp, investor_share_bp,
   unit_price_fen, hdd_ref, cdd_ref, term_days, min_amount, total_quota, risk_level, status)
VALUES
  ('HZ-PARK-01', '杭州萧山零碳园区 · 中央空调群控改造', '杭州萧山 · 3 号厂房',
   '磁悬浮主机 + 群控策略，目标节能 12%，投资人分成 60%', 486000, 1200, 6000, 68, 1250, 1680, 90, 10000, 2000000, 'mid', 'funding'),
  ('SZ-PUMP-02', '深圳前海 · 冷冻站水泵变频改造', '深圳前海 · 能源站',
   '6 台冷冻水泵变频 + 能效寻优，目标节能 9%，投资人分成 55%', 312000, 900, 5500, 72, 180, 2450, 60, 5000, 1200000, 'low', 'funding'),
  ('CD-ROOF-03', '成都天府 · 厂房屋顶光伏+储能协同', '成都天府 · 2 号厂区',
   '光伏自发自用 + 储能削峰，目标节能 15%，投资人分成 65%', 540000, 1500, 6500, 61, 980, 1420, 180, 20000, 3000000, 'high', 'funding')
ON CONFLICT (code) DO NOTHING;
