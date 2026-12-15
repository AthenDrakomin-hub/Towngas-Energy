/**
 * 全球能源情报 → 投资决策映射（前端/服务端共用纯函数）
 *
 * 定位：
 *   - 情报只产出「参考修正 / 情景建议」，不参与实际结算；
 *   - 最终出清、KPI 系数与分红口径仍由 src/lib/sectors.ts / hosting.ts 决定；
 *   - 旧调用（只传 { winRateBp }）保持兼容，新调用传 sectorKey / hostingCode 精确匹配板块与项目。
 */

export type IntelSource = "operator" | "market-feed" | "internal" | "static" | "world-monitor";
export type IntelImpact = "up" | "down" | "flat";
export type IntelStrength = 1 | 2 | 3;
export type IntelCategory = "geopolitics" | "shipping" | "policy" | "market" | "energy" | "weather";

export type WorldIntelSignal = {
  id: string;
  /** 一行标题（≤28 字） */
  title: string;
  /** 60–120 字事实与影响说明 */
  summary: string;
  category: IntelCategory;
  region: string;
  regionCode?: string;
  /** [lng, lat]：地球/地图热点落点 */
  coords?: [number, number];
  /** 关联板块 key（SECTORS）：pv/storage/load/green/carbon/vpp/efficiency/multi/heat/index */
  sectorKeys: string[];
  /** 关联托管项目 code */
  hostingCodes?: string[];
  impact: IntelImpact;
  strength: IntelStrength;
  source: IntelSource;
  sourceUrl?: string;
  observedAt: string;
  expiresAt?: string;
  confidence?: 1 | 2 | 3;
  /** 兼容旧调用：第一个关联板块 */
  sector?: string;
  /** 兼容旧调用：第一个关联托管项目 */
  hostingCode?: string;
};

export type IntelContribution = {
  signalId: string;
  title: string;
  region: string;
  category: IntelCategory;
  impact: IntelImpact;
  strength: IntelStrength;
  shiftBp: number;
};

export type DecisionAdjustment = {
  key: string;
  value: number;
  unit: string;
  note: string;
};

export type SectorDecisionParams = {
  winRateBp: number;
  riskNote?: string;
};

export type SectorDecisionResult = SectorDecisionParams & {
  contributions: IntelContribution[];
};

export type HostingDecisionParams = {
  scenario: "met" | "near" | "miss";
  costNote?: string;
};

export type HostingDecisionResult = HostingDecisionParams & {
  contributions: IntelContribution[];
};

export type WorldIntelAdjust = {
  sector?: SectorDecisionResult;
  hosting?: HostingDecisionResult;
  notes: string[];
};

export type WorldIntelSnapshot = {
  generatedAt: string;
  /** live=有真实运营/外部信号；mixed=混合；static=仅兜底 */
  source: "live" | "mixed" | "static";
  degraded: boolean;
  signals: WorldIntelSignal[];
};

/** 强度 → 参考修正（bp，10000 = 100%）：2% / 4% / 8% */
export const SHIFT_BP_BY_STRENGTH: Record<IntelStrength, number> = { 1: 200, 2: 400, 3: 800 };

/** 单板块合计参考修正封顶 ±15% */
export const MAX_TOTAL_SHIFT_BP = 1500;

/** 静态兜底：所有实时来源都不可用时保持页面可读（明确标注 source=static） */
export const WORLD_INTEL_STATIC: WorldIntelSignal[] = [
  {
    id: "static-calm-market",
    title: "主要能源市场运行平稳",
    summary: "主要能源市场运行平稳，暂无重大价格或供应冲击；当前无显著情报影响。",
    category: "energy",
    region: "全球",
    sectorKeys: [],
    impact: "flat",
    strength: 1,
    source: "static",
    observedAt: new Date().toISOString(),
  },
  {
    id: "static-calm-shipping",
    title: "全球主要航运枢纽通行正常",
    summary: "主要航运枢纽通行正常，暂无中断或绕航风险；当前无显著情报影响。",
    category: "shipping",
    region: "全球航运",
    sectorKeys: [],
    impact: "flat",
    strength: 1,
    source: "static",
    observedAt: new Date().toISOString(),
  },
];

export function isSignalActive(signal: WorldIntelSignal, now: number = Date.now()): boolean {
  if (!signal.expiresAt) return true;
  const expires = new Date(signal.expiresAt).getTime();
  return !Number.isFinite(expires) || expires > now;
}

export function activeSignals(signals: WorldIntelSignal[], now: number = Date.now()): WorldIntelSignal[] {
  return signals.filter((signal) => isSignalActive(signal, now));
}

export function contributesToSector(signal: WorldIntelSignal, sectorKey: string): boolean {
  if (signal.impact === "flat") return false;
  return signal.sectorKeys.includes(sectorKey) || signal.sectorKeys.includes("all");
}

export function contributesToHosting(signal: WorldIntelSignal, hostingCode: string): boolean {
  if (signal.impact === "flat") return false;
  return (signal.hostingCodes ?? []).includes(hostingCode);
}

export function sectorContributions(
  signals: WorldIntelSignal[],
  sectorKey: string,
  now: number = Date.now(),
): IntelContribution[] {
  const out: IntelContribution[] = [];
  for (const signal of activeSignals(signals, now)) {
    if (!contributesToSector(signal, sectorKey)) continue;
    const magnitude = SHIFT_BP_BY_STRENGTH[signal.strength] ?? 0;
    out.push({
      signalId: signal.id,
      title: signal.title,
      region: signal.region,
      category: signal.category,
      impact: signal.impact,
      strength: signal.strength,
      shiftBp: signal.impact === "up" ? magnitude : -magnitude,
    });
  }
  return out;
}

/** 单板块参考修正合计（受 ±15% 封顶约束） */
export function sectorIntelShiftBp(
  signals: WorldIntelSignal[],
  sectorKey: string,
  now: number = Date.now(),
): { shiftBp: number; contributions: IntelContribution[] } {
  const contributions = sectorContributions(signals, sectorKey, now);
  const raw = contributions.reduce((sum, item) => sum + item.shiftBp, 0);
  const shiftBp = Math.max(-MAX_TOTAL_SHIFT_BP, Math.min(MAX_TOTAL_SHIFT_BP, raw));
  return { shiftBp, contributions };
}

/** 兼容旧接口：不传 sectorKey 时退化为「全部有效信号叠加」（旧行为，仍封顶） */
export function adjustSectorWinRate(
  signals: WorldIntelSignal[],
  base: SectorDecisionParams,
  options?: { sectorKey?: string; now?: number },
): SectorDecisionResult {
  const now = options?.now ?? Date.now();
  const sectorKey = options?.sectorKey;
  let contributions: IntelContribution[];
  if (sectorKey) {
    contributions = sectorContributions(signals, sectorKey, now);
  } else {
    contributions = activeSignals(signals, now)
      .filter((s) => s.impact !== "flat")
      .map((s) => {
        const magnitude = SHIFT_BP_BY_STRENGTH[s.strength] ?? 0;
        return {
          signalId: s.id,
          title: s.title,
          region: s.region,
          category: s.category,
          impact: s.impact,
          strength: s.strength,
          shiftBp: s.impact === "up" ? magnitude : -magnitude,
        };
      });
  }
  const raw = contributions.reduce((sum, item) => sum + item.shiftBp, 0);
  const total = Math.max(-MAX_TOTAL_SHIFT_BP, Math.min(MAX_TOTAL_SHIFT_BP, raw));
  const adjustedBp = Math.max(0, Math.min(10_000, base.winRateBp + total));
  const riskNote = contributions.length
    ? contributions
        .map(
          (c) =>
            `${c.region} ${c.title}（参考修正 ${c.shiftBp > 0 ? "+" : ""}${(c.shiftBp / 100).toFixed(1)}%）`,
        )
        .join("；")
    : base.riskNote;
  return { ...base, winRateBp: adjustedBp, riskNote, contributions };
}

/** 托管项目：KPI 情景建议 + 成本侧提示（只做参考，不改 KPI 系数与分成比例） */
export function adjustHostingScenario(
  signals: WorldIntelSignal[],
  base: HostingDecisionParams,
  options?: { hostingCode?: string; now?: number },
): HostingDecisionResult {
  const now = options?.now ?? Date.now();
  const code = options?.hostingCode;
  const relevant = activeSignals(signals, now).filter((s) => {
    if (s.impact === "flat") return false;
    if (code) return contributesToHosting(s, code);
    return true;
  });

  let scenario = base.scenario;
  const notes: string[] = [];
  const contributions: IntelContribution[] = [];

  for (const signal of relevant) {
    const magnitude = SHIFT_BP_BY_STRENGTH[signal.strength] ?? 0;
    const shiftBp = signal.impact === "up" ? magnitude : -magnitude;
    let relevantToHosting = false;

    if (signal.category === "geopolitics" && signal.impact === "down" && signal.strength >= 2) {
      if (scenario === "met") scenario = "near";
      notes.push(`${signal.region} 地缘事件建议把托管 KPI 情景下调至「${scenario === "near" ? "接近达标" : scenario}」`);
      relevantToHosting = true;
    }
    if (signal.category === "shipping" && signal.impact === "down") {
      notes.push(`${signal.region} 航运风险：项目成本侧 +2% 提示，分成比例保持原样`);
      relevantToHosting = true;
    }
    if (signal.category === "market" && signal.sectorKeys.includes("carbon") && signal.impact === "up") {
      notes.push(`${signal.region} 碳价上行：节约电费 × 碳积分换算参考上浮，KPI 系数保持原样`);
      relevantToHosting = true;
    }
    if (signal.category === "energy" && signal.impact === "down") {
      notes.push(`${signal.region} 能源价格波动：项目成本侧承压提示`);
      relevantToHosting = true;
    }

    if (relevantToHosting || (code && contributesToHosting(signal, code))) {
      contributions.push({
        signalId: signal.id,
        title: signal.title,
        region: signal.region,
        category: signal.category,
        impact: signal.impact,
        strength: signal.strength,
        shiftBp,
      });
    }
  }

  return {
    ...base,
    scenario,
    costNote: notes.length ? notes.join("；") : base.costNote,
    contributions,
  };
}

/** 统一入口：把一组情报叠加到「板块 + 托管」两个决策面板上 */
export function applyIntelToDecision(
  signals: WorldIntelSignal[],
  decision: { sector?: SectorDecisionParams; hosting?: HostingDecisionParams; sectorKey?: string; hostingCode?: string; now?: number },
): WorldIntelAdjust {
  return {
    sector: decision.sector
      ? adjustSectorWinRate(signals, decision.sector, { sectorKey: decision.sectorKey, now: decision.now })
      : undefined,
    hosting: decision.hosting
      ? adjustHostingScenario(signals, decision.hosting, { hostingCode: decision.hostingCode, now: decision.now })
      : undefined,
    notes: activeSignals(signals, decision.now)
      .filter((s) => s.source !== "static" && s.impact !== "flat")
      .slice(0, 3)
      .map((s) => `${s.region} · ${s.title}`),
  };
}

/** UI 展示用：板块中文短名（与 sectors.ts 的 SECTORS 对齐） */
export const SECTOR_SHORT_LABEL: Record<string, string> = {
  pv: "光伏",
  storage: "储能",
  load: "负荷",
  green: "绿电",
  carbon: "碳资产",
  vpp: "虚拟电厂",
  efficiency: "能效",
  multi: "多能联供",
  heat: "供热",
  index: "综合",
};

export const CATEGORY_LABEL: Record<IntelCategory, string> = {
  geopolitics: "地缘",
  shipping: "航运",
  policy: "政策",
  market: "市场",
  energy: "能源",
  weather: "天气",
};

export const IMPACT_LABEL: Record<IntelImpact, string> = {
  up: "利好",
  down: "风险",
  flat: "中性",
};

export const SOURCE_LABEL: Record<IntelSource, string> = {
  operator: "运营情报",
  "market-feed": "市场适配",
  internal: "内部数据",
  static: "静态兜底",
  "world-monitor": "World Monitor",
};
