-- 无 DDL 变更；本文件仅记录「方向型研判接口下线」这件事，便于审计
-- 2026-12-13：/api/invest/bets、/api/rounds/[id]/bets、/api/chase(POST) 一律返回 410，
-- 参与入口统一收口到 /api/auction/bids（需求响应竞价）。
SELECT 'direction endpoints retired at 2026-12-13' AS note;
