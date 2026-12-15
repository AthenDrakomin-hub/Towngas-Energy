-- 020: 节能托管每日种子进度计划（项目创建后按天自动推进到满员）
CREATE TABLE IF NOT EXISTS hosting_seed_plans (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL,
  plan_date TEXT NOT NULL,
  amount BIGINT NOT NULL,
  applied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS hosting_seed_plans_product_date_uq
  ON hosting_seed_plans (product_id, plan_date);
CREATE INDEX IF NOT EXISTS hosting_seed_plans_pending_idx
  ON hosting_seed_plans (applied_at);
