-- 024：10 选 5 规则修正为「每期唯一中标结果 + 一张竞标单」
-- 1) 清理旧规则（每期 5 个中标、按板块逐笔结算）的测试竞标记录
DELETE FROM sector_bets
WHERE round_id IN (
  SELECT id FROM rounds
  WHERE period_type = '5m' AND array_length(sector_winners, 1) > 1
);

-- 2) 旧轮次多中标结果归一为单一中标板块（保留原第一中标/leader）
UPDATE rounds
SET
  sector_winners = ARRAY[COALESCE(sector_leader, sector_winners[1])],
  sector_leader = COALESCE(sector_leader, sector_winners[1])
WHERE period_type = '5m'
  AND array_length(sector_winners, 1) > 1
  AND COALESCE(sector_leader, sector_winners[1]) IS NOT NULL;

-- 3) 当前未结算轮次的展示榜单按新规则重新生成
UPDATE rounds
SET sector_ranking = '[]'::jsonb
WHERE period_type = '5m' AND status IN ('betting', 'locked');
