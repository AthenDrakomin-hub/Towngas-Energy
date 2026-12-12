-- ============================================================
-- 018：板块竞标（10 选 5，5 分钟一期）
--
-- 规则（按用户口径）：
--   1. 每期开放 10 个能源板块，用户最多选 5 个下注；
--   2. 前 4 分 30 秒可投，最后 30 秒封盘不可投；
--   3. 倒计时归零后 0–3 秒内开奖：按本期板块变化排序，前 5 名即「中标板块」；
--   4. 用户选中的板块若在中标名单内，按本金 ×1.95 结算；不在名单内的，本金没收；
--   5. 排序第一名为「龙头」，单独特写展示；
--   6. 开奖消耗的时间计入下一期，周而复始。
-- ============================================================

BEGIN;

-- 1) 每期的板块榜单与开奖结果（挂在 rounds 上，复用 5 分钟周期表）
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS sector_ranking JSONB;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS sector_winners TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS sector_leader  TEXT;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS draw_at        TIMESTAMPTZ;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS draw_ms        INTEGER;

-- 2) 板块押注（一个用户一期最多 5 条）
CREATE TABLE IF NOT EXISTS sector_bets (
  id            SERIAL PRIMARY KEY,
  round_id      INTEGER NOT NULL,
  user_id       INTEGER NOT NULL,
  sector_key    TEXT    NOT NULL,
  stake         BIGINT  NOT NULL,
  odds          REAL    NOT NULL DEFAULT 1.95,
  status        TEXT    NOT NULL DEFAULT 'open',   -- open | won | lost | refunded
  payout        BIGINT  NOT NULL DEFAULT 0,
  idem_key      TEXT    NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  settled_at    TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS sector_bets_idem_uq ON sector_bets (idem_key);
CREATE UNIQUE INDEX IF NOT EXISTS sector_bets_round_user_sector_uq
  ON sector_bets (round_id, user_id, sector_key);

-- 3) 对账视图
CREATE OR REPLACE VIEW v_sector_result AS
SELECT
  r.id                                   AS round_id,
  r.code,
  r.sector_leader                        AS leader,
  r.sector_winners                       AS winners,
  r.draw_ms,
  count(sb.id)                           AS bets,
  count(DISTINCT sb.user_id)             AS players,
  coalesce(sum(sb.stake), 0)             AS stake_total,
  coalesce(sum(sb.payout), 0)            AS payout_total,
  coalesce(sum(sb.stake), 0) - coalesce(sum(sb.payout), 0) AS house_net
FROM rounds r
LEFT JOIN sector_bets sb ON sb.round_id = r.id
WHERE r.period_type = '5m'
GROUP BY r.id;

COMMIT;

SELECT 'sector game schema ready' AS note;
