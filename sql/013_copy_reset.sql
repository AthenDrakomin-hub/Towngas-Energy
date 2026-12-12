-- ============================================================
-- 013：把库里已存在的「竞猜口径」种子内容改成能源运营口径
-- 背景：bootstrap 早期写入的公告/成就文案含「演算周期/投资份额/负期望/虚拟积分仅供体验」
-- 这些内容会通过 /api/announcements、/api/me/achievements 直接显示给用户，必须一起改。
-- 幂等：按 code / 标题匹配后更新，重复执行不产生重复行。
-- ============================================================

BEGIN;

-- 1) 公告：先清掉旧口径的三条，再写入新口径
DELETE FROM announcements
WHERE title IN (
  '碳汭星云 2.0 演算内核升级完成',
  '生态服务费率说明（5%）',
  '理性参与提醒'
);

INSERT INTO announcements (title, content, type, status, published_at)
VALUES
  (
    '零碳园区能源运营平台 2.0 上线',
    '平台已完成 2.0 内核切换：AIoT 边缘采集节点接入综合能源指数数据源 ES-77，5 分钟周期对齐精度提升至秒级。四大业务板块（港华绿电 / 港华碳资产 / 港华数能 / 港华综能）全部运行中。平台内碳积分仅用于记录节能贡献，不可提现、不可转让。',
    'info',
    'published',
    NOW()
  ),
  (
    '平台运营费率说明（5%）',
    '为维持激励体系与数据服务的可持续运行，每个研判周期按 5% 计提平台运营费，用于覆盖指数采集、数据校验与系统运维成本。该费用为平台唯一运营收入来源，不额外向用户收取。',
    'info',
    'published',
    NOW()
  ),
  (
    '研判节奏提醒',
    '1 分钟周期每天可产生数百次研判窗口，属于高频节奏。平台已内置每日参与上限、在线时长提醒与自助冷静期，可在「我的 - 参与保护」中按需开启。',
    'warning',
    'published',
    NOW()
  )
ON CONFLICT DO NOTHING;

-- 2) 成就：按 code 改名称与描述（不动奖励额度与条件）
UPDATE achievements SET name = '首次研判', description = '完成第一次综合能源指数研判' WHERE code = 'first_step';
UPDATE achievements SET name = '周期熟手', description = '累计参与 10 个研判周期' WHERE code = 'ten_rounds';
UPDATE achievements SET name = '长期观察者', description = '累计参与 50 个研判周期' WHERE code = 'half_century';
UPDATE achievements SET name = '规律洞察', description = '研判准确率 ≥ 55% 且完成结算 ≥ 20 次' WHERE code = 'sharp_eye';
UPDATE achievements SET name = '节能贡献者', description = '累计获得能效激励 10,000 碳积分' WHERE code = 'profit_10k';
UPDATE achievements SET name = '参与支柱', description = '累计参与份额 100,000 碳积分' WHERE code = 'volume_100k';

-- 3) 平台账户与节点名称（系统账户会出现在流水说明里）
UPDATE users SET nickname = '能效调节账户' WHERE username = '__platform__';
UPDATE users SET tags = '["能效调节节点"]'::jsonb WHERE role = 'bot';

-- 4) 文案配置：清掉按旧口径写入的行，前端回落到 content-config-defaults.ts 的新文案
DELETE FROM content_configs;

COMMIT;

SELECT 'announcements=' || count(*) FROM announcements;
SELECT 'achievements=' || count(*) FROM achievements;
