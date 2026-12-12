-- ============================================================
-- 016：节能托管「额度竞价认购」
--
-- 现状问题：托管认购是先到先得，热门项目只能拼手速，没有价格发现。
-- 改成：项目可配置为 auction 模式 —— 认购时同时报一个「额度溢价」
--       （0% / 2% / 5%，溢价全额计入项目募集额，平台不抽成），
--       到截止时间按溢价从高到低分配额度，同档按认购时间先后，
--       未中签的认购全额退回。
--
-- 为什么溢价归项目而不是平台：这是「投资人抢额度」的行为，
-- 溢价进项目改造资金池才讲得通；平台若抽这部分，就又变成抽水了。
-- ============================================================

BEGIN;

-- 1) 项目：分配模式与竞价截止
ALTER TABLE hosting_products ADD COLUMN IF NOT EXISTS allocation_mode TEXT NOT NULL DEFAULT 'fcfs';
ALTER TABLE hosting_products ADD COLUMN IF NOT EXISTS bid_deadline   TIMESTAMPTZ;

-- 2) 认购：溢价、分配结果
ALTER TABLE hosting_subscriptions ADD COLUMN IF NOT EXISTS premium_bp       INTEGER NOT NULL DEFAULT 0;
ALTER TABLE hosting_subscriptions ADD COLUMN IF NOT EXISTS allocated_amount BIGINT  NOT NULL DEFAULT 0;
ALTER TABLE hosting_subscriptions ADD COLUMN IF NOT EXISTS hold_idem        TEXT;

-- 3) 约束：mode 只能是 fcfs / auction；溢价 0–1000bp（0–10%）
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hosting_allocation_mode_chk') THEN
    ALTER TABLE hosting_products
      ADD CONSTRAINT hosting_allocation_mode_chk CHECK (allocation_mode IN ('fcfs', 'auction'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hosting_premium_chk') THEN
    ALTER TABLE hosting_subscriptions
      ADD CONSTRAINT hosting_premium_chk CHECK (premium_bp BETWEEN 0 AND 1000);
  END IF;
END $$;

-- 4) 视图：竞价清算对账
CREATE OR REPLACE VIEW v_hosting_allocation AS
SELECT
  p.id                                   AS product_id,
  p.code,
  p.name,
  p.allocation_mode,
  p.bid_deadline,
  p.total_quota,
  p.raised,
  COUNT(s.id) FILTER (WHERE s.status = 'pending_bid')                     AS pending_bids,
  COALESCE(SUM(s.amount) FILTER (WHERE s.status = 'pending_bid'), 0)      AS pending_amount,
  COUNT(s.id) FILTER (WHERE s.status = 'active')                          AS active_subs,
  COALESCE(MAX(s.premium_bp), 0)                                          AS max_premium_bp
FROM hosting_products p
LEFT JOIN hosting_subscriptions s ON s.product_id = p.id
GROUP BY p.id;

COMMIT;

-- 演示：把三个项目切成 auction 模式，截止时间设为 24 小时后
UPDATE hosting_products
SET allocation_mode = 'auction',
    bid_deadline = COALESCE(bid_deadline, now() + interval '24 hours')
WHERE code IN ('HZ-PARK-01', 'SZ-PUMP-02', 'CD-ROOF-03');

SELECT code, allocation_mode, bid_deadline FROM hosting_products ORDER BY code;
