-- 021: 节能托管种子进度暂停开关
ALTER TABLE hosting_products ADD COLUMN IF NOT EXISTS seed_paused BOOLEAN NOT NULL DEFAULT FALSE;
