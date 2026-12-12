import { describe, it, expect, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/db/schema", () => ({ agentProfiles: {}, agentRebates: {}, bets: {}, rounds: {}, users: {} }));
vi.mock("../ledger", () => ({ postLedger: vi.fn() }));
vi.mock("../logs", () => ({ logTerminal: vi.fn() }));

import { rebateAmountOf, MAX_REBATE_RATE_BP } from "../agent";

describe("rebateAmountOf — 返点金额（万分位费率，向下取整）", () => {
  it("30bp = 0.30%", () => {
    expect(rebateAmountOf(10000, 30)).toBe(30);
    expect(rebateAmountOf(100000, 30)).toBe(300);
  });

  it("向下取整，绝不向上（不制造凭空积分）", () => {
    expect(rebateAmountOf(999, 30)).toBe(2); // 2.997 → 2
    expect(rebateAmountOf(1, 30)).toBe(0);
  });

  it("零/负数输入直接返回 0", () => {
    expect(rebateAmountOf(0, 30)).toBe(0);
    expect(rebateAmountOf(-500, 30)).toBe(0);
    expect(rebateAmountOf(10000, 0)).toBe(0);
  });

  it("费率封顶 500bp = 5%，不允许配出高于服务费的比例", () => {
    expect(MAX_REBATE_RATE_BP).toBe(500);
    expect(rebateAmountOf(10000, 9999)).toBe(500);
  });
});
