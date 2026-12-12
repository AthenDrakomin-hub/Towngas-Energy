import { describe, it, expect } from "vitest";
import {
  PLAYS,
  PLAY_TYPES,
  buildFixedPlayPlan,
  buildPariPlayPlan,
  buildPlayPlan,
  compositeOf,
  evaluateRound,
  isValidPlayKey,
  limitsFor,
  winningKeyOf,
  type PlayBetRow,
  type RoundOutcome,
} from "../plays";

/** 造一个 10 位 car 数组，第 10 位是综合指数 */
function car(point: number): number[] {
  const base = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((n) => n !== point);
  return [...base.slice(0, 9), point];
}

const out = (cur: number, prev: number | null): RoundOutcome => {
  const o = evaluateRound(car(cur), prev === null ? null : car(prev));
  if (!o) throw new Error("outcome 不应为 null");
  return o;
};

function bet(id: number, playKey: string, amount: number, isFake = false): PlayBetRow {
  return { id, userId: id, playKey, amount, isFake };
}

describe("evaluateRound — 五个研判维度的统一口径", () => {
  it("综合指数取 car 第 10 位", () => {
    expect(compositeOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe(10);
    expect(compositeOf([1, 2, 3])).toBeNull();
    expect(compositeOf(null)).toBeNull();
  });

  it("走向以上一期为基准，三态齐全；无基准时判为无效", () => {
    expect(out(7, 5).trend).toBe("up");
    expect(out(4, 5).trend).toBe("down");
    expect(out(5, 5).trend).toBe("flat");

    const first = out(7, null);
    expect(first.trend).toBe("flat");
    expect(first.complete).toBe(false);
    expect(first.band).toBe("high");
  });

  it("区间 / 波动 / 点位 / 联合 与同一份指数严格一致", () => {
    const up = out(8, 6);
    expect(up.point).toBe(8);
    expect(up.band).toBe("high");
    expect(up.delta).toBe(2);
    expect(up.volatility).toBe("sharp");
    expect(up.joint).toBe("up_high");

    const down = out(3, 9);
    expect(down.point).toBe(3);
    expect(down.band).toBe("low");
    expect(down.delta).toBe(-6);
    expect(down.volatility).toBe("sharp");
    expect(down.joint).toBe("down_low");

    const calm = out(6, 5);
    expect(calm.delta).toBe(1);
    expect(calm.volatility).toBe("calm");
    expect(calm.joint).toBe("up_high");
  });

  it("点位 10 属于高位；持平不产生联合结果", () => {
    const ten = out(10, 1);
    expect(ten.point).toBe(10);
    expect(ten.band).toBe("high");
    expect(out(5, 5).joint).toBeNull();
  });
});

describe("winningKeyOf — 各维度命中键", () => {
  it("走向持平 / 无基准：本期无效（份额退回，不做单向通吃）", () => {
    expect(winningKeyOf("trend", out(5, 5))).toBeNull();
    expect(winningKeyOf("trend", out(5, null))).toBeNull();
    expect(winningKeyOf("joint", out(5, 5))).toBeNull();
  });

  it("客观维度不受走向影响", () => {
    expect(winningKeyOf("band", out(7, 7))).toBe("high");
    expect(winningKeyOf("volatility", out(7, 7))).toBe("calm");
    expect(winningKeyOf("point", out(7, 7))).toBe("p7");
  });

  it("无基准时波动维度也无法判定", () => {
    expect(winningKeyOf("volatility", out(7, null))).toBeNull();
  });
});

describe("buildFixedPlayPlan — 固定激励倍数的边界", () => {
  it("命中按倍数发放，未命中份额归入激励池", () => {
    const plan = buildFixedPlayPlan({
      type: "band",
      outcome: out(7, 5),
      odds: 1.9,
      bets: [bet(1, "high", 1000), bet(2, "low", 1000)],
    });
    expect(plan.winningKey).toBe("high");
    expect(plan.updates.find((u) => u.betId === 1)?.payout).toBe(1900);
    expect(plan.updates.find((u) => u.betId === 2)?.payout).toBe(0);
    expect(plan.totalPayout).toBe(1900);
    expect(plan.platformNet).toBe(100);
  });

  it("默认足额兑付：9.5 倍命中就拿 9500，平台当期净额可为负（承担波动）", () => {
    const plan = buildFixedPlayPlan({
      type: "point",
      outcome: out(7, 5),
      odds: 9.5,
      bets: [bet(1, "p7", 1000), bet(2, "p1", 100)],
    });
    expect(plan.capped).toBe(false);
    expect(plan.totalPayout).toBe(9500);
    expect(plan.platformNet).toBe(1100 - 9500);
  });

  it("异常熔断：显式传入更小的 capRatio 才按比例缩减", () => {
    const plan = buildFixedPlayPlan({
      type: "point",
      outcome: out(7, 5),
      odds: 9.5,
      capRatio: 1,
      bets: [bet(1, "p7", 1000), bet(2, "p1", 100)],
    });
    expect(plan.capped).toBe(true);
    expect(plan.totalPayout).toBe(1100);
    expect(plan.platformNet).toBe(0);
  });

  it("能效调节节点的份额被吸收，不参与发放", () => {
    const plan = buildFixedPlayPlan({
      type: "band",
      outcome: out(8, 5),
      odds: 1.9,
      bets: [bet(1, "high", 1000), bet(2, "high", 500, true)],
    });
    expect(plan.absorbed.map((a) => a.betId)).toEqual([2]);
    expect(plan.updates.map((u) => u.betId)).toEqual([1]);
  });

  it("本期无效时全退，平台净额 0", () => {
    const plan = buildFixedPlayPlan({
      type: "joint",
      outcome: out(5, 5),
      odds: 3.8,
      bets: [bet(1, "up_high", 1000)],
    });
    expect(plan.refunds).toHaveLength(1);
    expect(plan.platformNet).toBe(0);
  });
});

describe("buildPariPlayPlan — 走向维度按贡献分配", () => {
  it("命中方按 (参与总额−运营费)/命中方向份额 分配", () => {
    const plan = buildPariPlayPlan({
      type: "trend",
      outcome: out(8, 5),
      rakeRate: 0.05,
      bets: [bet(1, "up", 1000), bet(2, "down", 1000)],
    });
    expect(plan.winningKey).toBe("up");
    expect(plan.updates.find((u) => u.betId === 1)?.payout).toBe(1900);
    expect(plan.updates.find((u) => u.betId === 2)?.status).toBe("lost");
    expect(plan.platformNet).toBe(100);
  });

  it("双向都有人参与时，平台运营费恒为 5%", () => {
    const plan = buildPariPlayPlan({
      type: "trend",
      outcome: out(4, 9),
      rakeRate: 0.05,
      bets: [bet(1, "up", 5000), bet(2, "down", 5000)],
    });
    expect(plan.winningKey).toBe("down");
    expect(plan.platformNet).toBe(500);
  });

  it("无人命中时全部计入激励池", () => {
    const plan = buildPariPlayPlan({
      type: "trend",
      outcome: out(8, 5),
      rakeRate: 0.05,
      bets: [bet(1, "down", 1000)],
    });
    expect(plan.totalPayout).toBe(0);
    expect(plan.platformNet).toBe(1000);
  });

  it("持平退回、不收运营费", () => {
    const plan = buildPariPlayPlan({
      type: "trend",
      outcome: out(5, 5),
      rakeRate: 0.05,
      bets: [bet(1, "up", 1000)],
    });
    expect(plan.refunds).toHaveLength(1);
    expect(plan.platformNet).toBe(0);
  });
});

describe("buildPlayPlan 分派与维度目录", () => {
  it("按贡献分配与固定倍数分别走不同路径", () => {
    const pari = buildPlayPlan({
      type: "trend",
      outcome: out(9, 1),
      bets: [bet(1, "up", 1000), bet(2, "down", 1000)],
    });
    expect(pari.platformNet).toBe(100);

    const fixed = buildPlayPlan({ type: "band", outcome: out(9, 1), bets: [bet(1, "high", 1000)] });
    expect(fixed.winningKey).toBe("high");
    expect(fixed.totalPayout).toBe(1900);
  });

  it("每个维度的选项都可校验，非法选项一律拒绝", () => {
    expect(isValidPlayKey("trend", "up")).toBe(true);
    expect(isValidPlayKey("trend", "high")).toBe(false);
    expect(isValidPlayKey("point", "p10")).toBe(true);
    expect(isValidPlayKey("point", "p11")).toBe(false);
    expect(isValidPlayKey("joint", "up_high")).toBe(true);
    expect(isValidPlayKey("volatility", "sharp")).toBe(true);
    expect(PLAY_TYPES.every((t) => PLAYS[t].options.length > 1)).toBe(true);
  });

  it("份额档位取维度与周期的交集", () => {
    expect(limitsFor("point", "1m", 100, 5000)).toEqual({ min: 100, max: 5000 });
    expect(limitsFor("trend", "5m", 500, 20000)).toEqual({ min: 500, max: 20000 });
  });
});
