import { describe, it, expect } from "vitest";
import {
  DEFAULT_ALPHA,
  DEFAULT_BETA,
  allocateByShare,
  correctedBaseline,
  kpiFactorBp,
  splitPeriodSaving,
} from "../hosting";

describe("correctedBaseline — 基准线修正（托管纠纷的第一来源）", () => {
  it("气候与基准期一致时，修正后等于原基线", () => {
    const v = correctedBaseline({ baselineKwh: 100_000, hddRef: 1200, hddCur: 1200, cddRef: 1500, cddCur: 1500 });
    expect(v).toBe(100_000);
  });

  it("冷冬（HDD 上升）抬高基线，避免把「天冷多耗电」算成浪费", () => {
    const v = correctedBaseline({ baselineKwh: 100_000, hddRef: 1000, hddCur: 1200, cddRef: 1500, cddCur: 1500 });
    // 1 + 0.55 * 0.2 = 1.11
    expect(v).toBe(111_000);
  });

  it("暖冬（HDD 下降）压低基线，避免节能率虚高", () => {
    const v = correctedBaseline({ baselineKwh: 100_000, hddRef: 1000, hddCur: 800, cddRef: 1500, cddCur: 1500 });
    expect(v).toBe(89_000);
  });

  it("HDD/CDD 基准为 0 时该项不生效（无采暖负荷的项目不受影响）", () => {
    const v = correctedBaseline({ baselineKwh: 100_000, hddRef: 0, hddCur: 999, cddRef: 1500, cddCur: 1500 });
    expect(v).toBe(100_000);
  });

  it("修正系数被夹在 0.5~1.5，异常读数不会把基线放大成天文数字", () => {
    const clamp = correctedBaseline({ baselineKwh: 100_000, hddRef: 10, hddCur: 10_000, cddRef: 0, cddCur: 0 });
    expect(clamp).toBe(150_000);
    const floor = correctedBaseline({ baselineKwh: 100_000, hddRef: 10_000, hddCur: 1, cddRef: 0, cddCur: 0 });
    expect(floor).toBe(50_000);
  });

  it("常数与文档口径一致（ASHRAE Option C 简化）", () => {
    expect(DEFAULT_ALPHA).toBe(0.55);
    expect(DEFAULT_BETA).toBe(0.35);
  });
});

describe("kpiFactorBp — 三档 KPI 系数", () => {
  it("达标 100%、接近 80%、未达标 50%", () => {
    expect(kpiFactorBp(1200, 1200)).toEqual({ factorBp: 10_000, tier: "met", label: "达标" });
    expect(kpiFactorBp(1000, 1200).tier).toBe("near");
    expect(kpiFactorBp(1000, 1200).factorBp).toBe(8_000);
    expect(kpiFactorBp(300, 1200).tier).toBe("miss");
    expect(kpiFactorBp(300, 1200).factorBp).toBe(5_000);
  });

  it("超额完成不额外加成（不允许把超发包装成收益）", () => {
    expect(kpiFactorBp(5000, 1200).factorBp).toBe(10_000);
  });

  it("未设 KPI 的项目按满额计提", () => {
    expect(kpiFactorBp(0, 0).factorBp).toBe(10_000);
    expect(kpiFactorBp(0, 0).tier).toBe("met");
  });
});

describe("splitPeriodSaving — 一期节约量拆分", () => {
  it("节约电费 = 节约量 × 电价，投资人池 = 节约电费 × 分成 × KPI", () => {
    const split = splitPeriodSaving({
      baselineKwh: 100_000,
      actualKwh: 88_000,
      unitPriceFen: 68,
      investorShareBp: 6000,
      targetRateBp: 1200,
    });
    expect(split.savingKwh).toBe(12_000);
    expect(split.savingRateBp).toBe(1200);
    expect(split.savingAmount).toBe(12_000 * 68);
    expect(split.kpiFactorBp).toBe(10_000);
    expect(split.investorPool).toBe(Math.floor((12_000 * 68 * 6000) / 10_000));
    expect(split.platformShare).toBe(split.savingAmount - split.investorPool);
  });

  it("实际用电高于基线时节约为 0，不产生负收益（投资人不会被倒扣）", () => {
    const split = splitPeriodSaving({
      baselineKwh: 100_000,
      actualKwh: 105_000,
      unitPriceFen: 68,
      investorShareBp: 6000,
      targetRateBp: 1200,
    });
    expect(split.savingKwh).toBe(0);
    expect(split.investorPool).toBe(0);
    expect(split.platformShare).toBe(0);
  });

  it("KPI 未达标时投资人池按 50% 计提", () => {
    const split = splitPeriodSaving({
      baselineKwh: 100_000,
      actualKwh: 97_000,
      unitPriceFen: 68,
      investorShareBp: 6000,
      targetRateBp: 1200,
    });
    expect(split.savingRateBp).toBe(300);
    expect(split.kpiFactorBp).toBe(5_000);
    const gross = Math.floor((3_000 * 68 * 6000) / 10_000);
    expect(split.investorPool).toBe(Math.floor(gross / 2));
  });

  it("平台份额恒等于节约金额减投资人池（不产生凭空的钱）", () => {
    const split = splitPeriodSaving({
      baselineKwh: 100_000,
      actualKwh: 91_000,
      unitPriceFen: 72,
      investorShareBp: 5500,
      targetRateBp: 900,
    });
    expect(split.investorPool + split.platformShare).toBe(split.savingAmount);
  });
});

describe("allocateByShare — 按份额分配（最大余数法）", () => {
  it("分配总额严格等于池子，不多不少", () => {
    const out = allocateByShare(1000, [
      { id: 1, userId: 11, amount: 300 },
      { id: 2, userId: 12, amount: 300 },
      { id: 3, userId: 13, amount: 300 },
    ]);
    expect(out.reduce((a, b) => a + b.amount, 0)).toBe(1000);
  });

  it("余数按大小补齐，不会因为取整吞掉积分", () => {
    const out = allocateByShare(100, [
      { id: 1, userId: 1, amount: 1 },
      { id: 2, userId: 2, amount: 1 },
      { id: 3, userId: 3, amount: 1 },
    ]);
    expect(out.reduce((a, b) => a + b.amount, 0)).toBe(100);
    expect(out.map((o) => o.amount).sort((a, b) => b - a)).toEqual([34, 33, 33]);
  });

  it("比例悬殊时也不给 0 份额者乱发", () => {
    const out = allocateByShare(10, [
      { id: 1, userId: 1, amount: 1_000_000 },
      { id: 2, userId: 2, amount: 1 },
    ]);
    expect(out.reduce((a, b) => a + b.amount, 0)).toBe(10);
    expect(out.find((o) => o.subscriptionId === 1)?.amount).toBe(10);
  });

  it("池子或份额为 0 时返回空（不制造无源分红）", () => {
    expect(allocateByShare(0, [{ id: 1, userId: 1, amount: 100 }])).toEqual([]);
    expect(allocateByShare(100, [])).toEqual([]);
  });
});
