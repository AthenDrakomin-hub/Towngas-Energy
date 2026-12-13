-- ============================================================
-- 019_sms_login.sql
-- 手机号 + 短信验证码登录
-- 执行方式：psql "$DATABASE_URL" -f sql/019_sms_login.sql
-- ============================================================

BEGIN;

-- 1) 用户表加手机号（唯一，可空）
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
CREATE UNIQUE INDEX IF NOT EXISTS users_phone_uq ON users (phone);

-- 2) 短信验证码表（不存明文，存哈希；5 分钟过期，最多 5 次尝试）
CREATE TABLE IF NOT EXISTS sms_codes (
  id SERIAL PRIMARY KEY,
  phone VARCHAR(20) NOT NULL,
  code_hash TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'mock',
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sms_codes_phone_idx ON sms_codes (phone);
CREATE INDEX IF NOT EXISTS sms_codes_expires_idx ON sms_codes (expires_at);

-- 3) 短信发送节流（同手机号 60 秒内只发一次）
CREATE TABLE IF NOT EXISTS sms_throttle (
  phone VARCHAR(20) PRIMARY KEY,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
