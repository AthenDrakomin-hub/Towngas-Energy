import { describe, it, expect, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/db/schema", () => ({ bets: {}, chasePlanItems: {}, chasePlans: {}, rounds: {} }));
vi.mock("../ledger", () => ({ getAvailable: vi.fn() }));
vi.mock("../logs", () => ({ logTerminal: vi.fn() }));

import { chaseBudget, chaseStakeAt, CHASE_MAX_PERIODS } from "../chase";

describe("chaseStakeAt — 追号每期份额（纯函数）", () => {
  it("flat：每期等额", () => {
    expect(chaseStakeAt("flat", 1000, 1)).toBe(1000);
    expect(chaseStakeAt("flat", 1000, 7)).toBe(1000);
  });

  it("martingale：1,2,4,8 倍", () => {
    expect([1, 2, 3, 4].map((seq) => chaseStakeAt("martingale", 500, seq))).toEqual([500, 1000, 2000, 4000]);
  });

  it("fibonacci：1,1,2,3,5,8 倍", () => {
    expect([1, 2, 3, 4, 5, 6].map((seq) => chaseStakeAt("fibonacci", 100, seq))).toEqual([
      100, 100, 200, 300, 500, 800,
    ]);
  });

  it("受单期上限封顶，且不会低于 1", () => {
    expect(chaseStakeAt("martingale", 5000, 10, 20000)).toBe(20000);
    expect(chaseStakeAt("flat", 0, 1)).toBe(1);
  });

  it("预算 = 各期之和，翻倍策略呈指数增长", () => {
    expect(chaseBudget("flat", 1000, 5, Number.MAX_SAFE_INTEGER)).toBe(5000);
    expect(chaseBudget("martingale", 1000, 5, Number.MAX_SAFE_INTEGER)).toBe(31000);
    // 封顶后预算不再爆炸
    expect(chaseBudget("martingale", 1000, 20, 20000)).toBeLessThan(400000);
  });

  it("期数上限常量与 DDL CHECK 一致", () => {
    expect(CHASE_MAX_PERIODS).toBe(200);
  });
});
