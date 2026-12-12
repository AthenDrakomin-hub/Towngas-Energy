-- ============================================================
-- 017：清理 1 分钟周期的历史数据
--
-- 背景：1 分钟周期已下线（只保留 5 分钟）。它留下的 35 条轮次、15 笔出价、
--       15 条账本流水会一直出现在对账与看板里，需要清掉。
--
-- 清理原则：
--   1. 先归档再删除：被删的行全部进 backup_1m_* 表，可回滚；
--   2. 钱要平：这些轮次对该账号的净影响是 -46,110（扣罚 -57,000、补偿 +10,990、
--      老玩法本金 -100）。删记录前先把这笔钱按净额回补，余额与账本保持自洽；
--   3. 回补本身留一条 adjust 流水（幂等键 cleanup:1m:20261213），不静默改余额。
-- ============================================================

BEGIN;

-- 1) 归档（先存档，再删）
CREATE TABLE IF NOT EXISTS backup_1m_rounds  AS SELECT * FROM rounds WHERE period_type = '1m';
CREATE TABLE IF NOT EXISTS backup_1m_bets    AS
  SELECT b.* FROM bets b JOIN rounds r ON r.id = b.round_id WHERE r.period_type = '1m';
CREATE TABLE IF NOT EXISTS backup_1m_ledger  AS
  SELECT l.* FROM ledger_entries l
  WHERE l.ref_id IN (SELECT 'round:' || id FROM rounds WHERE period_type = '1m');
CREATE TABLE IF NOT EXISTS backup_1m_holds   AS
  SELECT f.* FROM fund_holds f
  WHERE f.ref_id IN (SELECT 'round:' || id FROM rounds WHERE period_type = '1m');
CREATE TABLE IF NOT EXISTS backup_1m_signals AS
  SELECT s.* FROM signals s
  WHERE s.round_id IN (SELECT id FROM rounds WHERE period_type = '1m');

-- 2) 计算净额
CREATE TEMP TABLE _1m_net ON COMMIT DROP AS
  SELECT l.user_id, SUM(l.amount) AS net
  FROM ledger_entries l
  WHERE l.ref_id IN (SELECT 'round:' || id FROM rounds WHERE period_type = '1m')
  GROUP BY l.user_id;

-- 3) 余额回补（幂等：已有 cleanup 流水则跳过）
UPDATE accounts a
SET balance = a.balance - n.net,
    updated_at = now()
FROM _1m_net n
WHERE a.user_id = n.user_id
  AND NOT EXISTS (SELECT 1 FROM ledger_entries WHERE idem_key = 'cleanup:1m:20261213');

-- 4) 回补流水（balance_after 取回补后的余额）
INSERT INTO ledger_entries (user_id, amount, type, ref_id, balance_after, remark, created_at, idem_key)
SELECT a.user_id, -n.net, 'adjust', 'cleanup:1m', a.balance,
       '清理 1 分钟周期历史记录：按净额回补（扣罚/补偿/本金一并冲销）', now(),
       'cleanup:1m:20261213'
FROM _1m_net n
JOIN accounts a ON a.user_id = n.user_id
WHERE NOT EXISTS (SELECT 1 FROM ledger_entries WHERE idem_key = 'cleanup:1m:20261213');

-- 5) 删除关联数据
DELETE FROM signals WHERE round_id IN (SELECT id FROM rounds WHERE period_type = '1m');
DELETE FROM fund_holds WHERE ref_id IN (SELECT 'round:' || id FROM rounds WHERE period_type = '1m');
DELETE FROM ledger_entries WHERE ref_id IN (SELECT 'round:' || id FROM rounds WHERE period_type = '1m');
DELETE FROM bets WHERE round_id IN (SELECT id FROM rounds WHERE period_type = '1m');
DELETE FROM rounds WHERE period_type = '1m';

COMMIT;

-- 6) 结果核对
SELECT 'rounds_1m_left'  AS item, count(*)::text AS value FROM rounds WHERE period_type = '1m'
UNION ALL SELECT 'backup_rounds',  count(*)::text FROM backup_1m_rounds
UNION ALL SELECT 'backup_bets',    count(*)::text FROM backup_1m_bets
UNION ALL SELECT 'backup_ledger',  count(*)::text FROM backup_1m_ledger
UNION ALL SELECT 'backup_holds',   count(*)::text FROM backup_1m_holds
UNION ALL SELECT 'backup_signals', count(*)::text FROM backup_1m_signals;
