import { describe, expect, it } from "vitest";
import {
  MAX_TOTAL_SHIFT_BP,
  WORLD_INTEL_STATIC,
  adjustHostingScenario,
  adjustSectorWinRate,
  applyIntelToDecision,
  isSignalActive,
  type WorldIntelSignal,
} from "@/lib/world-intel";
import { assembleSnapshot, normalizeSignal, sortSignals } from "@/lib/intel/aggregator";
import { buildOperatorSeed } from "@/lib/intel/seed";

const NOW = Date.parse("2026-12-15T04:00:00.000Z");

function signal(overrides: Partial<WorldIntelSignal>): WorldIntelSignal {
  return {
    id: "t-1",
    title: "测试信号",
    summary: "测试摘要",
    category: "market",
    region: "测试区域",
    sectorKeys: ["pv"],
    impact: "up",
    strength: 2,
    source: "operator",
    observedAt: new Date(NOW - 3600_000).toISOString(),
    expiresAt: new Date(NOW + 3600_000).toISOString(),
    ...overrides,
  };
}

describe("world-intel mapping", () => {
  it("只把命中 sectorKeys 的信号计入对应板块", () => {
    const signals = [signal({ id: "a", sectorKeys: ["pv"], impact: "up", strength: 2 })];
    const pv = adjustSectorWinRate(signals, { winRateBp: 3500 }, { sectorKey: "pv", now: NOW });
    const heat = adjustSectorWinRate(signals, { winRateBp: 3500 }, { sectorKey: "heat", now: NOW });
    expect(pv.winRateBp).toBe(3900);
    expect(pv.contributions).toHaveLength(1);
    expect(pv.contributions[0].shiftBp).toBe(400);
    expect(heat.winRateBp).toBe(3500);
    expect(heat.contributions).toHaveLength(0);
  });

  it("flat 与过期信号不计入", () => {
    const signals = [
      signal({ id: "flat", impact: "flat", sectorKeys: ["pv"] }),
      signal({ id: "expired", sectorKeys: ["pv"], expiresAt: new Date(NOW - 1000).toISOString() }),
    ];
    expect(isSignalActive(signals[1], NOW)).toBe(false);
    const res = adjustSectorWinRate(signals, { winRateBp: 4000 }, { sectorKey: "pv", now: NOW });
    expect(res.winRateBp).toBe(4000);
    expect(res.contributions).toHaveLength(0);
  });

  it("多信号叠加封顶 ±1500bp", () => {
    const signals = Array.from({ length: 5 }, (_, i) =>
      signal({ id: `up-${i}`, sectorKeys: ["pv"], impact: "up", strength: 3 }),
    );
    const res = adjustSectorWinRate(signals, { winRateBp: 3000 }, { sectorKey: "pv", now: NOW });
    expect(res.winRateBp).toBe(3000 + MAX_TOTAL_SHIFT_BP);
  });

  it("旧调用（不传 sectorKey）保持兼容并封顶", () => {
    const signals = [signal({ sectorKeys: ["multi"], impact: "down", strength: 3 })];
    const result = applyIntelToDecision(signals, { sector: { winRateBp: 3500 }, now: NOW });
    expect(result.sector?.winRateBp).toBe(2700);
    expect(result.notes[0]).toContain("测试区域");
  });

  it("托管情景：地缘 down×2 将 met 降为 near，near 不继续降档", () => {
    const signals = [signal({ category: "geopolitics", impact: "down", strength: 2, hostingCodes: ["CD-ROOF-03"] })];
    const met = adjustHostingScenario(signals, { scenario: "met" }, { hostingCode: "CD-ROOF-03", now: NOW });
    const near = adjustHostingScenario(signals, { scenario: "near" }, { hostingCode: "CD-ROOF-03", now: NOW });
    const other = adjustHostingScenario(signals, { scenario: "met" }, { hostingCode: "HZ-PARK-01", now: NOW });
    expect(met.scenario).toBe("near");
    expect(met.costNote).toContain("KPI 情景");
    expect(near.scenario).toBe("near");
    expect(other.scenario).toBe("met");
    expect(other.contributions).toHaveLength(0);
  });

  it("航运中断只给成本侧提示，不改变 KPI 情景", () => {
    const signals = [signal({ category: "shipping", impact: "down", strength: 3, hostingCodes: ["CD-ROOF-03"] })];
    const res = adjustHostingScenario(signals, { scenario: "met" }, { hostingCode: "CD-ROOF-03", now: NOW });
    expect(res.scenario).toBe("met");
    expect(res.costNote).toContain("航运风险");
  });
});

describe("world-intel aggregator", () => {
  it("运营种子带关联板块与托管项目，且具备有效坐标", () => {
    const seed = buildOperatorSeed(NOW);
    expect(seed.length).toBeGreaterThanOrEqual(6);
    for (const s of seed) {
      expect(s.sectorKeys.length).toBeGreaterThan(0);
      expect(s.sector).toBe(s.sectorKeys[0]);
      expect(s.coords).toHaveLength(2);
      expect(s.observedAt <= new Date(NOW).toISOString()).toBe(true);
    }
  });

  it("normalizeSignal 过滤非法输入并补齐兼容字段", () => {
    expect(normalizeSignal({ id: "x" })).toBeNull();
    const normalized = normalizeSignal({
      id: "op-x",
      title: "标题",
      summary: "摘要内容",
      region: "区域",
      category: "energy",
      impact: "down",
      strength: 2,
      sectorKeys: ["pv", "green"],
      hostingCodes: ["HZ-PARK-01"],
      coords: [120.2, 30.2],
      source: "operator",
    });
    expect(normalized?.sector).toBe("pv");
    expect(normalized?.hostingCode).toBe("HZ-PARK-01");
  });

  it("所有来源为空或全部过期时回退静态兜底", () => {
    const expired = [signal({ id: "old", expiresAt: new Date(NOW - 1000).toISOString() })];
    const snap = assembleSnapshot(expired, NOW);
    expect(snap.source).toBe("static");
    expect(snap.degraded).toBe(true);
    expect(snap.signals.length).toBe(WORLD_INTEL_STATIC.length);
  });

  it("正常快照优先展示显著、高强度信号并去重（同 id 后者覆盖）", () => {
    const a = signal({ id: "dup", title: "旧标题", impact: "up", strength: 1 });
    const b = signal({ id: "dup", title: "新标题", impact: "down", strength: 3 });
    const c = signal({ id: "flat", impact: "flat", strength: 3, sectorKeys: [] });
    const snap = assembleSnapshot([a, b, c], NOW);
    expect(snap.source).toBe("live");
    expect(snap.degraded).toBe(false);
    expect(snap.signals.filter((s) => s.id === "dup")).toHaveLength(1);
    expect(snap.signals[0].id).toBe("dup");
    expect(snap.signals[0].title).toBe("新标题");
    expect(sortSignals(snap.signals)[0].impact).not.toBe("flat");
  });
});
