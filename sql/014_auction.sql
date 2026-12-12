-- ============================================================
-- 014：研判模式 → 竞标模式（需求响应竞价）
--
-- 背景：客户明确否掉「看涨/看空」——那看起来像博彩，不像投资。
-- 改成电力需求响应（DR）里真实的竞价机制：
--   每期平台发布一个「可调负荷需求」→ 园区按报价投标可削减能力 →
--   平台按报价从低到高清算（低价优先，这是 DR 的标准规则）→
--   周期结束后按实际削减量考核履约 → 履约部分拿补偿，未履约扣履约保证金。
--
-- 复用既有表结构，只加列，不删列（历史研判记录仍可读）。
-- ============================================================

BEGIN;

-- 1) 周期：本期标段（需求、清算结果、履约结果）
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS demand_kw     INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS bid_kw        BIGINT  NOT NULL DEFAULT 0;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS clearing_price REAL;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS awarded_kw    BIGINT  NOT NULL DEFAULT 0;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS actual_cut_kw BIGINT  NOT NULL DEFAULT 0;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS performance_bp INTEGER;

-- 2) 出价（原 bets）：报价 + 中标量 + 保证金
ALTER TABLE bets ADD COLUMN IF NOT EXISTS bid_price       REAL;
ALTER TABLE bets ADD COLUMN IF NOT EXISTS awarded_kw      BIGINT NOT NULL DEFAULT 0;
ALTER TABLE bets ADD COLUMN IF NOT EXISTS clearing_price  REAL;
ALTER TABLE bets ADD COLUMN IF NOT EXISTS bond_idem       TEXT;

CREATE INDEX IF NOT EXISTS bets_round_price_idx ON bets (round_id, bid_price);

-- 3) 视图：竞标清算对账（每期需求量 / 投标量 / 清算价 / 中标量 / 履约率）
CREATE OR REPLACE VIEW v_auction_result AS
SELECT
  r.id                                   AS round_id,
  r.code,
  r.period_type,
  r.demand_kw,
  r.bid_kw,
  r.clearing_price,
  r.awarded_kw,
  r.actual_cut_kw,
  r.performance_bp,
  COUNT(b.id)                            AS bid_count,
  COUNT(DISTINCT b.user_id)              AS bidder_count,
  COALESCE(SUM(b.awarded_kw), 0)         AS awarded_sum,
  COALESCE(SUM(b.payout), 0)             AS compensation_paid
FROM rounds r
LEFT JOIN bets b ON b.round_id = r.id AND b.bid_price IS NOT NULL
GROUP BY r.id;

COMMIT;

SELECT 'rounds has demand_kw: ' || EXISTS (
  SELECT 1 FROM information_schema.columns WHERE table_name='rounds' AND column_name='demand_kw'
)::text;
