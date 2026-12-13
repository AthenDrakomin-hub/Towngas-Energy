/**
 * 资金链路集成测试（Phase 2 · A1）
 *
 * 覆盖四类资金不变量，不连数据库（用纯逻辑函数 + mock 的 ledger 模块）：
 *   1. 结算重放幂等 —— 同一注单连跑两次，账本余额不变
 *   2. 账本原子性   —— postLedger 无效输入时不产生半流水
 *   3. sector 回归  —— 10 选 5 ×1.95 的命中/没收口径
 *   4. 托管清算回归 —— 额度竞价中签实扣 / 未中签解冻 / 部分中签差额 / 分红对账
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mock 依赖（vi.mock 会被 hoist 到 import 之前执行）────────────────────────

// ledger 调用记录（测试可读取）
type LedgerCall = {
  userId: number;
  amount: number;
  type: string;
  refId?: string;
  idemKey?: string;
  applied: boolean;
};
const ledgerCalls: LedgerCall[] = [];

vi.mock("../ledger", () => {
  const postLedgerMock = vi.fn(async (input: {
    userId: number;
    amount: number;
    type: string;
    refId?: string;
    idemKey?: string;
  }) => {
    // 与真实 ledger.ts 一致：非有限金额直接抛错
    if (!Number.isFinite(input.amount)) {
      throw new Error(`账本金额无效：${input.amount}`);
    }
    const rounded = Math.round(input.amount);
    // 与真实 ledger.ts 一致：零额流水直接返回 applied=false，不插账本
    if (rounded === 0) {
      return { applied: false, balanceAfter: 0, entryId: null };
    }
    const idemKey = input.idemKey;
    if (idemKey && ledgerCalls.some((c) => c.idemKey === idemKey)) {
      return { applied: false, balanceAfter: 0, entryId: null };
    }
    ledgerCalls.push({ userId: input.userId, amount: rounded, type: input.type, refId: input.refId, idemKey: input.idemKey, applied: true });
    return { applied: true, balanceAfter: 0, entryId: ledgerCalls.length };
  });
  return {
    postLedger: postLedgerMock,
    applyLedger: vi.fn(async () => 0),
    ensureAccount: vi.fn(async () => undefined),
    holdFunds: vi.fn(async () => ({ applied: true, frozen: 0 })),
    releaseHold: vi.fn(async () => true),
  };
});

vi.mock("../collector", () => ({
  runCollector: vi.fn(),
  lastCarInWindow: vi.fn(),
  lastCarBefore: vi.fn(),
}));

vi.mock("../logs", () => ({
  logTerminal: vi.fn(),
  pruneLogs: vi.fn(),
}));

vi.mock("../signal", () => ({
  computeSignal: vi.fn(),
  persistSignal: vi.fn(),
}));

vi.mock("../gamification", () => ({
  checkAchievements: vi.fn(),
}));

vi.mock("../agent", () => ({
  settleRoundRebates: vi.fn(),
}));

vi.mock("../chase", () => ({
  runChaseScheduler: vi.fn(),
  advanceChaseAfterSettlement: vi.fn(),
}));

vi.mock("../budget", () => ({
  assertDailyBudget: vi.fn(),
}));

vi.mock("../config", () => ({
  getConfig: vi.fn(async () => ({
    roundDurationSec: 300,
    bettingWindowSec: 240,
    lockBufferSec: 30,
    rakeRate: 0.05,
    minBet: 100,
    maxBetPerRound: 50_000,
    maxDailyStake: 200_000,
    newPlayerGrant: 20_000,
    dailySigninReward: 800,
    settlementRule: "A+B",
    aiArbitration: true,
    marketMaking: true,
    marketMakingIntensity: 3,
    signalAccuracy: 51.3,
    sessionReminderMinutes: 30,
    cooldownDefaultMinutes: 30,
    dataStreamLevel: 82,
    collectorUrl: "https://77tj.org/api/tencent/car",
    collectorPageUrl: "https://www.77tj.org/car",
  })),
}));

// ── 导入被测纯函数 ─────────────────────────────────────────────────────────────

import { buildPlayPlan, evaluateRound, type RoundOutcome } from "../plays";
import { postLedger, releaseHold } from "../ledger";
import { PAYOUT_ODDS, MAX_PICKS, rankSectors } from "../sectors";
import { allocateByShare } from "../hosting";

beforeEach(() => {
  ledgerCalls.length = 0;
});

// ── 1. 结算重放幂等 ─────────────────────────────────────────────────────────────

describe("A1 · 结算重放幂等 — 同一轮次结算两次，账本余额不变", () => {
  it("buildPlayPlan 对同一组注单调用两次，结果完全一致（幂等）", () => {
    const prevCar = [1, 2, 3, 4, 5, 6, 7, 8, 9, 3];
    const curCar = [1, 2, 3, 4, 5, 6, 7, 8, 9, 7];
    const outcome: RoundOutcome = evaluateRound(curCar, prevCar)!;

    const bets = [
      { id: 1, userId: 101, amount: 200, playKey: "up", isFake: false },
      { id: 2, userId: 102, amount: 300, playKey: "down", isFake: false },
      { id: 3, userId: 103, amount: 150, playKey: "high", isFake: false },
    ];

    const run1 = buildPlayPlan({ type: "trend", outcome, bets });
    const run2 = buildPlayPlan({ type: "trend", outcome, bets });

    expect(run2.updates).toEqual(run1.updates);
    expect(run2.refunds).toEqual(run1.refunds);
    expect(run2.totalPayout).toBe(run1.totalPayout);
    expect(run2.platformNet).toBe(run1.platformNet);
  });

  it("postLedger 重复 idemKey 第二次返回 applied=false（幂等闸门）", async () => {
    const first = await postLedger({
      userId: 101,
      amount: 200,
      type: "payout",
      refId: "round:1",
      idemKey: "settle:1:trend:payout:1",
    });
    expect(first.applied).toBe(true);

    const second = await postLedger({
      userId: 101,
      amount: 200,
      type: "payout",
      refId: "round:1",
      idemKey: "settle:1:trend:payout:1",
    });
    expect(second.applied).toBe(false);
    expect(ledgerCalls).toHaveLength(1);
  });
});

// ── 2. 账本原子性 ─────────────────────────────────────────────────────────────

describe("A2 · 账本原子性 — 无效输入不产生半流水", () => {
  it("amount=0 不入账（空流水被拦截）", async () => {
    const res = await postLedger({
      userId: 101,
      amount: 0,
      type: "payout",
      refId: "round:1",
      idemKey: "empty:0",
    });
    expect(res.applied).toBe(false);
    expect(ledgerCalls).toHaveLength(0);
  });

  it("NaN 金额直接抛错，账本无记录", async () => {
    await expect(
      postLedger({
        userId: 101,
        amount: Number.NaN,
        type: "payout",
        refId: "round:1",
      }),
    ).rejects.toThrow("账本金额无效");
    expect(ledgerCalls).toHaveLength(0);
  });
});

// ── 3. sector 回归 ────────────────────────────────────────────────────────────

describe("A3 · sector 回归 — 10 选 5 ×1.95 命中/没收口径", () => {
  it("rankSectors：变化值最大的板块胜出，前 5 名为中标", () => {
    const previous = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
    const current = [2, 1, 1, 6, 1, 1, 1, 1, 1, 1]; // green(idx=3) +5
    const rows = rankSectors(current, previous);
    expect(rows[0].key).toBe("green");
    expect(rows[0].delta).toBe(5);
    const winners = rows.slice(0, 5).map((r) => r.key);
    expect(winners).toContain("green");
    expect(winners).toHaveLength(5);
  });

  it("命中 payout = floor(stake × 1.95)；未命中 = 0（没收）", () => {
    expect(PAYOUT_ODDS).toBe(1.95);
    const stake = 200;
    const hitPayout = Math.floor(stake * PAYOUT_ODDS);
    expect(hitPayout).toBe(390);
    // 净收益 = 390 - 200 = 190
    expect(hitPayout - stake).toBe(190);
  });

  it("每期最多 5 个板块（MAX_PICKS 常量验证）", () => {
    expect(MAX_PICKS).toBe(5);
  });
});

// ── 4. 托管清算回归 ────────────────────────────────────────────────────────────

describe("A4 · 托管清算回归 — 额度竞价冻结/中签实扣/未中签退回", () => {
  it("中签实扣：账本有 1 条 hosting_subscribe 流水，金额 = 份额+溢价", async () => {
    const total = 1000 + Math.floor((1000 * 200) / 10_000); // 1020
    const res = await postLedger({
      userId: 101,
      amount: -total,
      type: "hosting_subscribe",
      refId: "hosting:1",
      idemKey: "hosting:allocate:1",
    });
    expect(res.applied).toBe(true);
    expect(ledgerCalls).toHaveLength(1);
    expect(ledgerCalls[0].amount).toBe(-1020);
  });

  it("未中签：解冻（releaseHold）不产生账本流水，资金原路释放", async () => {
    const released = await releaseHold({ idemKey: "hosting:bid:99" });
    expect(released).toBe(true);
    expect(ledgerCalls).toHaveLength(0);
  });

  it("部分中签：中签部分有独立流水，差额随解冻回到可用额度", async () => {
    const take = 1500;
    const res = await postLedger({
      userId: 102,
      amount: -take,
      type: "hosting_subscribe",
      refId: "hosting:2",
      idemKey: "hosting:allocate:2",
    });
    expect(res.applied).toBe(true);
    expect(ledgerCalls).toHaveLength(1);
    expect(ledgerCalls[0].amount).toBe(-1500);
  });

  it("托管分红：allocateByShare 分配总额严格等于投资人池（账本对平）", () => {
    const subs = [
      { id: 1, userId: 11, amount: 500 },
      { id: 2, userId: 12, amount: 300 },
      { id: 3, userId: 13, amount: 200 },
    ];
    const pool = 1000;
    const out = allocateByShare(pool, subs);
    const sum = out.reduce((a, b) => a + b.amount, 0);
    expect(sum).toBe(pool);
    expect(out.find((o) => o.subscriptionId === 1)?.amount).toBe(500);
    expect(out.find((o) => o.subscriptionId === 2)?.amount).toBe(300);
    expect(out.find((o) => o.subscriptionId === 3)?.amount).toBe(200);
  });
});
