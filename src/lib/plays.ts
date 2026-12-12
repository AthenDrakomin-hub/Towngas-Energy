import type { PeriodKey } from "./constants";
import { PLAY_COPY } from "./copy";

/**
 * 研判维度矩阵（能源口径）
 *
 * 平台对外的说法是「用综合能源指数（EEI）做运营研判」，因此五个维度都必须能对应到
 * 园区能源运营里讲得通的问题，而不是彩票盘口：
 *
 *   维度        回答的运营问题                 判定口径                     激励方式
 *   trend       指数比上一期是升还是降          本期 vs 上期                  按贡献分配（95% 发放）
 *   band        本期负荷处于高峰还是平段        ≥6 高位 / ≤5 低位            固定 1.90 倍
 *   volatility  本期波动是剧烈还是平缓          变动 ≥2 点 / ≤1 点            固定 1.90 倍
 *   point       本期点位具体落在哪一档          1–10 单点                     固定 9.50 倍
 *   joint       走向与区间的联合判断            四项组合                      固定 3.80 倍
 *
 * 三条硬约束（与旧版一致，只是换了名字）：
 *   1. 所有维度共用同一次指数快照，避免同一期出现多套口径；
 *   2. 数据缺口 / 无上一期基准时，相关维度判为无效并原路退回份额，不做「庄家通吃」；
 *   3. 固定倍数维度必须给平台留边际，`capRatio` 仅作异常熔断（默认≈倍数，正常不触发）。
 */

export type PlayType = "trend" | "band" | "volatility" | "point" | "joint";
export type OddsMode = "pari" | "fixed";

export type PlayOption = { key: string; label: string; odds: number };

export type PlayDefinition = {
  type: PlayType;
  label: string;
  short: string;
  mode: OddsMode;
  /** 固定倍数；pari 模式为参考值（仅展示） */
  odds: number;
  /** 激励发放比例对应的平台运营费率 */
  rakeRate: number;
  minBet: number;
  maxBet: number;
  /** 单期该维度总赔付上限系数（异常熔断，正常≈倍数） */
  capRatio: number;
  options: PlayOption[];
  description: string;
};

const TREND_ODDS = 1.95;
const BINARY_ODDS = 1.9;
const POINT_ODDS = 9.5;
const JOINT_ODDS = 3.8;

function options(type: PlayType, odds: number): PlayOption[] {
  const labels = PLAY_COPY[type].options;
  return Object.entries(labels).map(([key, label]) => ({ key, label, odds }));
}

export const PLAYS: Record<PlayType, PlayDefinition> = {
  trend: {
    type: "trend",
    label: PLAY_COPY.trend.label,
    short: PLAY_COPY.trend.short,
    mode: "pari",
    odds: TREND_ODDS,
    rakeRate: 0.05,
    minBet: 100,
    maxBet: 200_000,
    capRatio: 2,
    options: options("trend", TREND_ODDS),
    description: PLAY_COPY.trend.description,
  },
  band: {
    type: "band",
    label: PLAY_COPY.band.label,
    short: PLAY_COPY.band.short,
    mode: "fixed",
    odds: BINARY_ODDS,
    rakeRate: 0.05,
    minBet: 100,
    maxBet: 50_000,
    capRatio: 2,
    options: options("band", BINARY_ODDS),
    description: PLAY_COPY.band.description,
  },
  volatility: {
    type: "volatility",
    label: PLAY_COPY.volatility.label,
    short: PLAY_COPY.volatility.short,
    mode: "fixed",
    odds: BINARY_ODDS,
    rakeRate: 0.05,
    minBet: 100,
    maxBet: 50_000,
    capRatio: 2,
    options: options("volatility", BINARY_ODDS),
    description: PLAY_COPY.volatility.description,
  },
  point: {
    type: "point",
    label: PLAY_COPY.point.label,
    short: PLAY_COPY.point.short,
    mode: "fixed",
    odds: POINT_ODDS,
    rakeRate: 0.05,
    minBet: 100,
    maxBet: 10_000,
    capRatio: 9.6,
    options: options("point", POINT_ODDS),
    description: PLAY_COPY.point.description,
  },
  joint: {
    type: "joint",
    label: PLAY_COPY.joint.label,
    short: PLAY_COPY.joint.short,
    mode: "fixed",
    odds: JOINT_ODDS,
    rakeRate: 0.05,
    minBet: 100,
    maxBet: 20_000,
    capRatio: 3.9,
    options: options("joint", JOINT_ODDS),
    description: PLAY_COPY.joint.description,
  },
};

export const PLAY_TYPES = Object.keys(PLAYS) as PlayType[];

export function isPlayType(value: string): value is PlayType {
  return (PLAY_TYPES as string[]).includes(value);
}

export function getPlay(type: string): PlayDefinition {
  if (!isPlayType(type)) throw new Error(`未知研判维度：${type}`);
  return PLAYS[type];
}

/**
 * 一期研判所需的全部口径，所有维度共用同一次计算。
 * prevPoint 为空（首期 / 数据缺口）时，trend / volatility / joint 判为无效。
 */
export type RoundOutcome = {
  point: number;
  prevPoint: number | null;
  delta: number | null;
  digitSum: number;
  trend: "up" | "down" | "flat";
  band: "high" | "low";
  volatility: "sharp" | "calm" | null;
  joint: string | null;
  /** 是否具备完整行情（有上一期基准） */
  complete: boolean;
};

export function compositeOf(car: number[] | null | undefined): number | null {
  if (!car || car.length < 10) return null;
  const v = Number(car[car.length - 1]);
  return Number.isFinite(v) ? v : null;
}

export function evaluateRound(car: number[] | null, prevCar: number[] | null): RoundOutcome | null {
  const point = compositeOf(car);
  if (point === null) return null;
  const prevPoint = compositeOf(prevCar);
  const delta = prevPoint === null ? null : point - prevPoint;
  const digitSum = (car ?? []).reduce((a, b) => a + (Number.isFinite(Number(b)) ? Number(b) : 0), 0);
  const band: "high" | "low" = point >= 6 ? "high" : "low";
  const trend: "up" | "down" | "flat" = delta === null ? "flat" : delta > 0 ? "up" : delta < 0 ? "down" : "flat";
  const volatility: "sharp" | "calm" | null = delta === null ? null : Math.abs(delta) >= 2 ? "sharp" : "calm";
  return {
    point,
    prevPoint,
    delta,
    digitSum,
    trend,
    band,
    volatility,
    joint: delta === null || trend === "flat" ? null : `${trend}_${band}`,
    complete: prevPoint !== null,
  };
}

/** 当前维度在这一期的命中键；null = 本期该维度无效（份额原路退回） */
export function winningKeyOf(type: PlayType, outcome: RoundOutcome): string | null {
  switch (type) {
    case "trend":
      return outcome.complete && outcome.trend !== "flat" ? outcome.trend : null;
    case "band":
      return outcome.band;
    case "volatility":
      return outcome.volatility;
    case "point":
      return `p${outcome.point}`;
    case "joint":
      return outcome.joint;
    default:
      return null;
  }
}

export type PlayBetRow = { id: number; userId: number; amount: number; playKey: string; isFake: boolean };

export type PlayPayoutPlan = {
  type: PlayType;
  winningKey: string | null;
  totalStake: number;
  totalPayout: number;
  platformNet: number;
  capped: boolean;
  updates: { betId: number; userId: number; amount: number; payout: number; status: string }[];
  refunds: { betId: number; userId: number; amount: number }[];
  absorbed: { betId: number; userId: number; amount: number }[];
};

/**
 * 固定倍数结算（平台承担波动）。
 * 默认足额兑付；传入更小的 capRatio 只在异常情形（倍数被改、数据错乱）按比例缩减。
 */
export function buildFixedPlayPlan(input: {
  type: PlayType;
  outcome: RoundOutcome;
  bets: PlayBetRow[];
  odds: number;
  capRatio?: number;
}): PlayPayoutPlan {
  const def = getPlay(input.type);
  const winningKey = winningKeyOf(input.type, input.outcome);
  const totalStake = input.bets.reduce((a, b) => a + b.amount, 0);
  const base: PlayPayoutPlan = {
    type: input.type,
    winningKey,
    totalStake,
    totalPayout: 0,
    platformNet: totalStake,
    capped: false,
    updates: [],
    refunds: [],
    absorbed: [],
  };

  if (winningKey === null) {
    base.refunds = input.bets.map((b) => ({ betId: b.id, userId: b.userId, amount: b.amount }));
    base.platformNet = 0;
    return base;
  }

  const live = input.bets.filter((b) => !b.isFake);
  base.absorbed = input.bets.filter((b) => b.isFake).map((b) => ({ betId: b.id, userId: b.userId, amount: b.amount }));

  const rawWinners = live.filter((b) => b.playKey === winningKey);
  const rawPayout = rawWinners.reduce((a, b) => a + Math.round(b.amount * input.odds), 0);
  const stakeTotal = live.reduce((a, b) => a + b.amount, 0);
  const capRatio = input.capRatio ?? def.capRatio;
  const capValue = Math.floor(stakeTotal * capRatio);
  const scale = capValue > 0 && rawPayout > capValue ? capValue / rawPayout : 1;
  base.capped = scale < 1;

  let payoutSum = 0;
  base.updates = live.map((b) => {
    const won = b.playKey === winningKey;
    const payout = won ? Math.floor(Math.round(b.amount * input.odds) * scale) : 0;
    payoutSum += payout;
    return { betId: b.id, userId: b.userId, amount: b.amount, payout, status: won ? "won" : "lost" };
  });
  base.totalPayout = payoutSum;
  base.platformNet = totalStake - payoutSum - base.absorbed.reduce((a, b) => a + b.amount, 0);
  return base;
}

/** 按贡献分配（trend 维度）：只吃本维度自己的份额池，抽 5% 平台运营费 */
export function buildPariPlayPlan(input: {
  type: PlayType;
  outcome: RoundOutcome;
  bets: PlayBetRow[];
  rakeRate: number;
}): PlayPayoutPlan {
  const winningKey = winningKeyOf(input.type, input.outcome);
  const totalStake = input.bets.reduce((a, b) => a + b.amount, 0);
  const base: PlayPayoutPlan = {
    type: input.type,
    winningKey,
    totalStake,
    totalPayout: 0,
    platformNet: 0,
    capped: false,
    updates: [],
    refunds: [],
    absorbed: [],
  };
  if (winningKey === null) {
    base.refunds = input.bets.map((b) => ({ betId: b.id, userId: b.userId, amount: b.amount }));
    return base;
  }

  const live = input.bets.filter((b) => !b.isFake);
  const fake = input.bets.filter((b) => b.isFake);
  base.absorbed = fake.map((b) => ({ betId: b.id, userId: b.userId, amount: b.amount }));

  const liveStake = live.reduce((a, b) => a + b.amount, 0);
  const winStake = live.filter((b) => b.playKey === winningKey).reduce((a, b) => a + b.amount, 0);
  const rakeAmount = Math.floor(Math.min(liveStake, totalStake) * input.rakeRate);
  const distributable = liveStake - rakeAmount;
  const ratio = winStake > 0 ? distributable / winStake : 0;

  let payoutSum = 0;
  base.updates = live.map((b) => {
    const won = b.playKey === winningKey;
    const payout = won && winStake > 0 ? Math.round(b.amount * ratio) : 0;
    payoutSum += payout;
    return { betId: b.id, userId: b.userId, amount: b.amount, payout, status: won && winStake > 0 ? "won" : "lost" };
  });
  base.totalPayout = payoutSum;
  base.platformNet = totalStake - payoutSum;
  if (winStake === 0 && totalStake > 0) base.platformNet = totalStake;
  return base;
}

/** 统一结算入口：按维度模式分派 */
export function buildPlayPlan(input: { type: PlayType; outcome: RoundOutcome; bets: PlayBetRow[] }): PlayPayoutPlan {
  const def = getPlay(input.type);
  return def.mode === "pari"
    ? buildPariPlayPlan({ type: input.type, outcome: input.outcome, bets: input.bets, rakeRate: def.rakeRate })
    : buildFixedPlayPlan({ type: input.type, outcome: input.outcome, bets: input.bets, odds: def.odds, capRatio: def.capRatio });
}

export function isValidPlayKey(type: PlayType, key: string): boolean {
  return getPlay(type).options.some((o) => o.key === key);
}

/** 该维度在某周期下的份额档位（维度档位与周期档位取交集） */
export function limitsFor(type: PlayType, period: PeriodKey, periodMin: number, periodMax: number) {
  const def = getPlay(type);
  return { min: Math.max(def.minBet, periodMin), max: Math.min(def.maxBet, periodMax) };
}
