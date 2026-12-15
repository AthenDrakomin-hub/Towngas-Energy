-- 022: 实名认证闭环字段、清理旧支付通道配置、短信配置沿用 platform_config
ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_submitted_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_reviewed_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_review_note TEXT;
ALTER TABLE users ALTER COLUMN kyc_status SET DEFAULT 'unverified';

-- 旧数据默认值归一：没有提交过实名资料的 pending 视为未认证
UPDATE users
SET kyc_status = 'unverified'
WHERE (kyc_status IS NULL OR kyc_status = 'pending')
  AND (real_name IS NULL OR real_name = '')
  AND (id_card IS NULL OR id_card = '');

-- 清理旧支付通道（USDT/Okpay/银行旧字段）；新充值通道使用 recharge.channels
DELETE FROM platform_config WHERE key LIKE 'payment.%';
