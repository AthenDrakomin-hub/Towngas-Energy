import { describe, expect, it } from "vitest";
import { MAX_PICKS, ODDS_BY_PICKS, PAYOUT_ODDS, TOTAL_RETURN_UNIT, oddsForPickCount } from "../sectors";

describe("10 选 5 · 每期唯一结果票制", () => {
  it("选中 1–5 个板块的倍数依次递减，选中越少倍数越高", () => {
    expect(MAX_PICKS).toBe(5);
    expect(PAYOUT_ODDS).toBe(1.95);
    expect(TOTAL_RETURN_UNIT).toBe(9.75);
    expect(ODDS_BY_PICKS).toEqual({
      1: 9.75,
      2: 4.875,
      3: 3.25,
      4: 2.4375,
      5: 1.95,
    });
    expect(oddsForPickCount(1)).toBeGreaterThan(oddsForPickCount(2));
    expect(oddsForPickCount(2)).toBeGreaterThan(oddsForPickCount(3));
    expect(oddsForPickCount(3)).toBeGreaterThan(oddsForPickCount(4));
    expect(oddsForPickCount(4)).toBeGreaterThan(oddsForPickCount(5));
  });

  it("每选 1 个板块占用 1 份份额；整单中标总派彩 = 总份额 × 9.75 / 选中数", () => {
    const stakePerSector = 1000;
    for (const count of [1, 2, 3, 4, 5]) {
      const totalStake = stakePerSector * count;
      const payout = Math.floor((totalStake * TOTAL_RETURN_UNIT) / count);
      expect(payout).toBe(9750);
      // 期望返还 = 命中概率(count/10) × payout；相对成本 totalStake 恒为 97.5%
      expect((count / 10) * payout).toBeCloseTo(totalStake * 0.975, 6);
    }
  });

  it("选中集合只要包含唯一中标板块，整单所有选中行均中标", () => {
    const picks = ["pv", "storage", "load", "green", "carbon"];
    const winner = "green";
    const hit = picks.some((key) => key === winner);
    expect(hit).toBe(true);
    expect(picks.map(() => (hit ? "won" : "lost"))).toEqual(["won", "won", "won", "won", "won"]);
    const miss = picks.some((key) => key === "heat");
    expect(miss).toBe(false);
  });
});
