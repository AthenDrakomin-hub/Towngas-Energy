import type { IntelCategory, IntelImpact, IntelStrength, WorldIntelSignal } from "@/lib/world-intel";

/**
 * 运营情报种子（P0）
 *
 * 说明：
 *   - 这里的条目是平台运营维护的「全球能源情报」初始内容，定时相对当前时间生成 observedAt / expiresAt，
 *     避免演示环境出现过期数据；
 *   - 仅作为 UI 的参考修正与情景建议，不参与任何结算；
 *   - 运营可在部署目录 data/world-intel.json 追加/覆盖同 id 条目（见 aggregator.ts），无需改代码。
 */

type SeedInput = {
  id: string;
  title: string;
  summary: string;
  category: IntelCategory;
  region: string;
  regionCode: string;
  coords: [number, number];
  sectorKeys: string[];
  hostingCodes?: string[];
  impact: IntelImpact;
  strength: IntelStrength;
  /** 相对当前时间的小时数（用于生成 observedAt） */
  hoursAgo: number;
  /** 有效期（小时） */
  validHours: number;
};

const SEEDS: SeedInput[] = [
  {
    id: "op-shipping-redsea",
    title: "红海航线中断，LNG 与光伏设备运期延长",
    summary:
      "红海主要航线临时停航，亚欧 LNG 与光伏设备运输周期延长，多能联供与绿电项目的执行成本上升；相关板块短期波动放大。",
    category: "shipping",
    region: "红海 / 亚欧航线",
    regionCode: "red-sea",
    coords: [38.5, 20.0],
    sectorKeys: ["multi", "green"],
    hostingCodes: ["CD-ROOF-03"],
    impact: "down",
    strength: 3,
    hoursAgo: 1.2,
    validHours: 36,
  },
  {
    id: "op-market-carbon",
    title: "全国碳价上行，绿电与碳资产关注度提升",
    summary:
      "全国碳市场配额价格连续走高，绿电交易与碳资产管理的边际价值提升，光伏与绿电板块获得更多资金关注。",
    category: "market",
    region: "全国碳市场",
    regionCode: "cn-carbon",
    coords: [116.4, 39.9],
    sectorKeys: ["carbon", "green", "pv"],
    hostingCodes: ["CD-ROOF-03"],
    impact: "up",
    strength: 2,
    hoursAgo: 2.5,
    validHours: 48,
  },
  {
    id: "op-market-power-spread",
    title: "华东峰谷价差扩大，储能与虚拟电厂弹性提升",
    summary:
      "华东电网迎峰度冬期间峰谷价差进一步扩大，储能调峰与虚拟电厂的套利空间提升，柔性负荷响应价值同步上行。",
    category: "market",
    region: "华东电网",
    regionCode: "east-china-grid",
    coords: [120.2, 30.2],
    sectorKeys: ["storage", "vpp", "load"],
    hostingCodes: ["HZ-PARK-01", "SZ-PUMP-02"],
    impact: "up",
    strength: 2,
    hoursAgo: 3.1,
    validHours: 24,
  },
  {
    id: "op-policy-gba-green",
    title: "大湾区绿电交易扩容，分布式光伏需求上行",
    summary:
      "粤港澳大湾区绿电交易准入与规模进一步扩大，工商业分布式光伏与绿电服务需求提升，相关项目并网预期改善。",
    category: "policy",
    region: "粤港澳大湾区",
    regionCode: "greater-bay-area",
    coords: [114.1, 22.5],
    sectorKeys: ["green", "pv"],
    hostingCodes: ["SZ-PUMP-02"],
    impact: "up",
    strength: 2,
    hoursAgo: 4.0,
    validHours: 72,
  },
  {
    id: "op-geo-energy-corridor",
    title: "中东能源通道摩擦升级，执行风险上升",
    summary:
      "中东主要能源运输通道摩擦升级，LNG 与设备交付存在延迟风险；多能联供与集中供热板块的执行不确定性增加。",
    category: "geopolitics",
    region: "中东 · 能源通道",
    regionCode: "middle-east",
    coords: [46.0, 26.0],
    sectorKeys: ["multi", "heat"],
    hostingCodes: ["CD-ROOF-03"],
    impact: "down",
    strength: 2,
    hoursAgo: 0.8,
    validHours: 24,
  },
  {
    id: "op-energy-lng-spot",
    title: "LNG 现货价格波动，多能联供成本侧承压",
    summary:
      "东北亚 LNG 现货价格短时波动，气电与多能联供的燃料成本存在不确定性，集中供热项目的成本侧需要关注。",
    category: "energy",
    region: "东北亚 · LNG 现货",
    regionCode: "northeast-asia",
    coords: [128.0, 35.0],
    sectorKeys: ["multi", "heat"],
    hostingCodes: ["HZ-PARK-01"],
    impact: "down",
    strength: 1,
    hoursAgo: 5.2,
    validHours: 18,
  },
  {
    id: "op-policy-efficiency",
    title: "成渝工业节能诊断提速，能效服务需求释放",
    summary:
      "成渝地区推进重点用能企业节能诊断与改造，能效服务与碳资产盘查需求逐步释放，相关服务板块景气度改善。",
    category: "policy",
    region: "成渝地区",
    regionCode: "chengyu",
    coords: [104.1, 30.6],
    sectorKeys: ["efficiency", "carbon"],
    impact: "up",
    strength: 1,
    hoursAgo: 6.0,
    validHours: 48,
  },
];

export function buildOperatorSeed(now: number = Date.now()): WorldIntelSignal[] {
  return SEEDS.map((seed) => ({
    id: seed.id,
    title: seed.title,
    summary: seed.summary,
    category: seed.category,
    region: seed.region,
    regionCode: seed.regionCode,
    coords: seed.coords,
    sectorKeys: seed.sectorKeys,
    hostingCodes: seed.hostingCodes,
    impact: seed.impact,
    strength: seed.strength,
    source: "operator" as const,
    observedAt: new Date(now - seed.hoursAgo * 3_600_000).toISOString(),
    expiresAt: new Date(now + seed.validHours * 3_600_000).toISOString(),
    confidence: 2,
    sector: seed.sectorKeys[0],
    hostingCode: seed.hostingCodes?.[0],
  }));
}
