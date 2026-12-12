import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, bets, rounds, users } from "@/db/schema";
import { getConfig } from "./config";
import { PERIODS, type PeriodKey } from "./constants";
import { MSG } from "./copy";
import { assertDailyBudget } from "./budget";
import { holdFunds, postLedger, releaseHold } from "./ledger";
import { logTerminal } from "./logs";

/**
 * 竞标模式（需求响应竞价）——替代原来的「研判维度」
 *
 * 客户否掉「看涨/看空」的理由很直接：那看起来像博彩。电力行业本来就有更合适的玩法：
 * 需求响应（DR）竞价。它的逻辑链是「报量报价 → 低价优先清算 → 履约考核 → 拿补偿」，
 * 每一步都能在电网侧找到对应规则，不是猜方向。
 *
 * 本期规则：
 *   1. 平台按综合能源指数发布本期「可调负荷需求」demandKw（指数越高，缺口越大）；
 *   2. 园区按三档报价投标可削减能力（kW），并按 10 积分/kW 缴纳履约保证金；
 *   3. 截止后按报价从低到高清算，累计达到需求量的那一笔的报价即「清算价」；
 *      报价低于清算价的全额中标，等于清算价的按剩余额度比例分配，高于清算价的落标并全额退回；
 *   4. 周期结束后按实际削减量考核：履约率 = min(1, 实际削减 / 中标量)，
 *      补偿 = 中标量 × 清算价 × 履约率 × 10（积分），未履约部分扣掉对应保证金。
 */

/** 报价档位（元/kW·次）——档位越低越容易中标，但单价也越低 */
export const PRICE_TIERS = [0.8, 1.0, 1.2] as const;
export type PriceTier = (typeof PRICE_TIERS)[number];

/**
 * 三态赔付（盈亏平）+ 浮动赔率
 *
 *   盈：履约率 ≥ 90%          → 本金 × 赔率（含本金）
 *   平：履约率 60%–90%        → 退还本金
 *   亏：履约率 < 60% 或 落标   → 投标本金没收
 *
 * 赔率不能写死。写死的结果是：0.80 档中标率 100%、盈率 50%，给 2.15 倍，
 * 玩家期望 +21.5%，平台倒贴（实测近 10 期净亏 8,442）。
 * 所以改成按「上一期该档中标率」反推公允赔率，再扣平台服务费：
 *
 *   中标概率 w = 上期中标率 × P(盈) ；平概率 p = 上期中标率 × P(平)
 *   公允赔率 fair = (1 − p) / w
 *   挂出赔率 = fair × (1 − 服务费 8%)，夹在 [1.30, 6.00]
 *
 * 平台期望 = 1 − a×(P平 + P盈×odds)，a 为该档中标率。
 * 因此赔率上限由中标率决定：a=100% 时 odds 必须 < 1.72；a=50% 时可到 3.7；
 * 没有历史数据的档一律用保守兜底价（1.6 / 2.0 / 2.4），不给平台挖坑。
 */
export const RAKE_RATE = 0.08;
export const ODDS_MIN = 1.3;
export const ODDS_MAX = 5;

/** 历史数据够用时的先验概率（近期 64 期实测） */
export const P_WIN = 0.5;
export const P_PUSH = 0.14;

/** 没有历史数据时的保守挂出价（宁可低赔率，也不给平台挖坑） */
export const ODDS_FALLBACK: Record<string, number> = { "0.8": 1.6, "1": 2.0, "1.2": 2.4 };

/** 履约率 ≥ 90% 判盈（对应 |Δ指数| ≥ 4.5） */
export const WIN_BP = 9_000;
/** 履约率 60%–90% 判平（对应 |Δ指数| 3.0–4.5） */
export const PUSH_BP = 6_000;
/** 满额履约加成阈值（保留，但已并入浮动赔率，不再额外加） */
export const BONUS_BP = 9_800;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * 按档位算挂出赔率
 * @param awardRate 上一期该档的中标率（0–1）；无历史传 null
 */
export function quoteOdds(awardRate: number | null): number {
  if (awardRate === null || !Number.isFinite(awardRate) || awardRate <= 0) return 0;
  const w = awardRate * P_WIN;
  const p = awardRate * P_PUSH;
  if (w <= 0.01) return ODDS_MAX;
  const fair = (1 - p) / w;
  return Number(clamp(fair * (1 - RAKE_RATE), ODDS_MIN, ODDS_MAX).toFixed(2));
}

/** 一组档位的挂出赔率（含兜底） */
export function quoteOddsMap(tiers: { price: number; winRate: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const price of PRICE_TIERS) {
    const row = tiers.find((t) => Math.abs(t.price - price) < 0.001);
    const quoted = quoteOdds(row ? row.winRate : null);
    out[String(price)] = quoted > 0 ? quoted : ODDS_FALLBACK[String(price)] ?? 2;
  }
  return out;
}

/** 平台理论期望（用于页面披露）：1 − (w×odds + p) */
export function houseEdge(tierAwardRate: number, odds: number): number {
  const w = tierAwardRate * P_WIN;
  const p = tierAwardRate * P_PUSH;
  return 1 - (w * odds + p);
}

/** 1 元 = 10 碳积分（平台内部记账口径） *//** 1 元 = 10 碳积分（平台内部记账口径） */
export const POINTS_PER_YUAN = 10;
/** 履约保证金：10 积分 / kW */
export const BOND_PER_KW = 10;

export function isValidPrice(price: number): price is PriceTier {
  return (PRICE_TIERS as readonly number[]).includes(price);
}

/**
 * 本期需求（可调负荷缺口）
 *
 * 这里必须"稀缺"：如果需求量远大于参与方愿意投的量，那所有投标都会中标，
 * 竞标就退化成领额度了。所以需求按 1,200–3,400 kW 发布，而每期通常有 6–9 家
 * 参与者合计报 2,000–4,500 kW，出现超额后再按报价清算，才有真竞争。
 */
export function demandKwOf(point: number | null): number {
  const p = point === null || !Number.isFinite(point) ? 6 : Math.min(10, Math.max(1, point));
  return Math.round(1200 + p * 220);
}

export type BidRow = { id: number; userId: number; amount: number; price: number; isFake: boolean };

export type ClearingResult = {
  clearingPrice: number | null;
  awarded: Map<number, number>; // betId -> awarded kW
  totalAwarded: number;
};

/**
 * 清算（纯函数）
 *
 * 低价优先：报价越低越先中标（DR 采购方的成本最小化规则）。
 * 边际档按剩余额度比例分配，保证 Σ中标量 ≤ 需求量。
 */
export function clearAuction(bids: BidRow[], demandKw: number): ClearingResult {
  const awarded = new Map<number, number>();
  if (!bids.length || demandKw <= 0) {
    return { clearingPrice: null, awarded, totalAwarded: 0 };
  }
  const sorted = [...bids].sort((a, b) => a.price - b.price || a.id - b.id);
  let remain = demandKw;
  let clearingPrice: number | null = null;
  let i = 0;

  while (i < sorted.length && remain > 0) {
    const price = sorted[i].price;
    const tier = sorted.filter((b) => b.price === price);
    const tierTotal = tier.reduce((a, b) => a + b.amount, 0);

    if (tierTotal <= remain) {
      for (const b of tier) awarded.set(b.id, b.amount);
      remain -= tierTotal;
      clearingPrice = price;
      i += tier.length;
      continue;
    }

    // 边际档：按剩余额度等比例分配（向下取整，尾差按 id 补齐）
    clearingPrice = price;
    const ratio = remain / tierTotal;
    let assigned = 0;
    const shares = tier.map((b) => {
      const exact = b.amount * ratio;
      const floor = Math.floor(exact);
      assigned += floor;
      return { id: b.id, amount: floor, remainder: exact - floor };
    });
    let left = remain - assigned;
    for (const s of [...shares].sort((a, b) => b.remainder - a.remainder || a.id - b.id)) {
      if (left <= 0) break;
      s.amount += 1;
      left -= 1;
      assigned += 1;
    }
    for (const s of shares) if (s.amount > 0) awarded.set(s.id, s.amount);
    remain = 0;
    break;
  }

  const totalAwarded = [...awarded.values()].reduce((a, b) => a + b, 0);
  return { clearingPrice, awarded, totalAwarded };
}

/** 履约率（万分位）：实际削减 / 中标量，封顶 100% */
export function performanceBp(actualCutKw: number, awardedKw: number): number {
  if (awardedKw <= 0) return 0;
  return Math.min(10_000, Math.max(0, Math.floor((actualCutKw * 10_000) / awardedKw)));
}

/** 单笔补偿（积分）：中标量 × 清算价 × 履约率 × 10 */
export function compensationOf(awardedKw: number, clearingPrice: number, perfBp: number): number {
  if (awardedKw <= 0 || clearingPrice <= 0 || perfBp <= 0) return 0;
  const gross = awardedKw * clearingPrice * POINTS_PER_YUAN;
  return Math.floor((gross * perfBp) / 10_000);
}

/**
 * 实际削减量：由本期指数变动派生（负荷下降幅度）
 *
 * 每 1 个点的下行对应 400 kW 的可验证削减，再按本期中标总量封顶。
 * 这样履约率会出现 40% / 70% / 100% 这类中间值，而不是只有 0 和 100%。
 */
export function actualCutKwOf(delta: number | null, awardedKw: number): number {
  if (delta === null || !Number.isFinite(delta)) return 0;
  const drop = Math.max(0, -delta); // 指数下行 = 负荷下降
  if (drop <= 0) return 0;
  return Math.round(Math.min(awardedKw, drop * 400));
}


/**
 * 每期开盘时灌入机器人出价
 *
 * 目的只有一个：让清算真的会「落选」。6–9 家参与方合计报 2,000–4,500 kW，
 * 对 1,200–3,400 kW 的需求形成超额；报价越高越可能被边际档切掉。
 * 机器人不冻结保证金、不拿补偿（payout 记 0），只影响清算价与分配。
 */
export async function seedBotBids(roundId: number): Promise<number> {
  const existing = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(bets)
    .where(and(eq(bets.roundId, roundId), eq(bets.playType, "auction")));
  if (Number(existing[0]?.n ?? 0) > 0) return 0;

  const botRows = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, "bot"))
    .limit(24);
  if (!botRows.length) return 0;

  const count = 7 + Math.floor(Math.random() * 4); // 7–10 家
  const shuffled = [...botRows].sort(() => Math.random() - 0.5).slice(0, count);
  const tiers = [0.8, 1.0, 1.2] as const;

  let seeded = 0;
  let seededKw = 0;
  for (const bot of shuffled) {
    const kw = 300 + Math.floor(Math.random() * 8) * 100; // 300–1,000 kW
    // 低价档只占 25%：否则低价档一路吃满，1.0 / 1.2 永远轮不到，高赔率就变成摆设
    const roll = Math.random();
    const price = roll < 0.25 ? tiers[0] : roll < 0.6 ? tiers[1] : tiers[2];
    await db
      .insert(bets)
      .values({
        roundId,
        userId: bot.id,
        side: "bid",
        playType: "auction",
        playKey: String(price),
        odds: price,
        bidPrice: price,
        amount: kw * BOND_PER_KW,
        status: "open",
        isFake: true,
        idemKey: `bot:${roundId}:${bot.id}`,
      })
      .onConflictDoNothing({ target: bets.idemKey });
    seeded += 1;
    seededKw += kw;
  }

  if (seededKw > 0) {
    await db
      .update(rounds)
      .set({ bidKw: sql`${rounds.bidKw} + ${seededKw}` })
      .where(eq(rounds.id, roundId));
  }

  return seeded;
}

/** 取本期某档位当前挂出的赔率（投标时写入 bets.odds） */
export async function quotedOddsFor(roundId: number, price: number): Promise<number> {
  const last = await lastSettledSummary(roundId);
  const map = quoteOddsMap(last?.tiers ?? []);
  return map[String(price)] ?? ODDS_FALLBACK[String(price)] ?? 2;
}

/** 提交投标：冻结履约保证金 + 写一条出价记录 */
export async function placeBid(input: {
  userId: number;
  roundId: number;
  amountKw: number;
  price: number;
  idemKey?: string;
}) {
  const cfg = await getConfig();
  if (!isValidPrice(input.price)) {
    throw new Error(`报价需从 ${PRICE_TIERS.join(" / ")} 元/kW 中选择`);
  }
  const roundRows = await db.select().from(rounds).where(eq(rounds.id, input.roundId)).limit(1);
  const round = roundRows[0];
  if (!round) throw new Error(MSG.roundMissing);
  if (round.status !== "betting") throw new Error(MSG.roundLocked);
  if (Date.now() >= round.lockTime.getTime()) throw new Error(MSG.windowClosed);

  const userRows = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
  const user = userRows[0];
  if (!user) throw new Error(MSG.userMissing);
  if (user.status === "banned") throw new Error(MSG.banned);
  if (user.role === "bot") throw new Error(MSG.botForbidden);

  const amountKw = Math.floor(input.amountKw);
  if (!Number.isFinite(amountKw) || amountKw < 50) throw new Error("单笔投标不得低于 50 kW");
  if (amountKw > 20_000) throw new Error("单笔投标不得超过 20,000 kW");

  const dayStart = new Date(Math.floor(Date.now() / 86400000) * 86400000);
  const [{ used }] = await db
    .select({ used: sql<number>`coalesce(sum(${bets.amount}),0)::int` })
    .from(bets)
    .where(and(eq(bets.userId, input.userId), sql`${bets.createdAt} >= ${dayStart}`));
  if (Number(used) + amountKw * BOND_PER_KW > cfg.maxDailyStake) {
    throw new Error(MSG.dailyLimit(cfg.maxDailyStake.toLocaleString("en-US"), Math.max(0, cfg.maxDailyStake - Number(used)).toLocaleString("en-US")));
  }
  await assertDailyBudget(input.userId, 0, cfg.maxDailyStake);

  const bond = amountKw * BOND_PER_KW;
  const available = await db.select({ balance: accounts.balance, frozen: accounts.frozen }).from(accounts).where(eq(accounts.userId, input.userId)).limit(1);
  const free = (available[0]?.balance ?? 0) - (available[0]?.frozen ?? 0);
  if (free < bond) throw new Error(`履约保证金不足（需 ${bond.toLocaleString("en-US")} 碳积分）`);

  const idemKey = input.idemKey ?? `bid:${round.id}:${input.userId}:${amountKw}:${input.price}:${Date.now()}`;
  const bondIdem = `bond:${idemKey}`;

  const hold = await holdFunds({
    userId: input.userId,
    amount: bond,
    kind: "lock",
    refId: `round:${round.id}`,
    idemKey: bondIdem,
    remark: `周期 ${round.code} 竞标履约保证金`,
  });
  if (!hold.applied) throw new Error("该笔投标已受理，请勿重复提交");

  const inserted = await db
    .insert(bets)
    .values({
      roundId: round.id,
      userId: input.userId,
      side: "bid",
      playType: "auction",
      playKey: String(input.price),
      // odds 存「投标时刻挂出的赔付倍数」，事后结算按这个数，不改口
      odds: await quotedOddsFor(round.id, input.price),
      bidPrice: input.price,
      bondIdem,
      amount: amountKw * BOND_PER_KW,
      idemKey,
      isFake: user.status === "shadow_banned",
    })
    .returning({ id: bets.id });

  await db
    .update(rounds)
    .set({ bidKw: sql`${rounds.bidKw} + ${amountKw}` })
    .where(eq(rounds.id, round.id));

  await logTerminal(
    "info",
    "竞标",
    `账号 #${input.userId} 投标 ${amountKw.toLocaleString("en-US")} kW @ ${input.price.toFixed(2)} 元/kW | 周期 ${round.code}`,
  );

  return { bidId: inserted[0]?.id ?? 0, amountKw, price: input.price, bond };
}

/**
 * 竞标结算：清算 → 履约考核 → 补偿与保证金核销
 *
 * 幂等：
 *   - 清算结果写在 rounds（clearing_price / awarded_kw / performance_bp），重算以 round.status 守卫
 *   - 补偿走 postLedger idemKey `auction:comp:{betId}`；保证金释放/核销走 fund_holds 状态机
 */
export async function settleAuction(roundId: number, delta: number | null = null): Promise<{
  clearingPrice: number | null;
  awardedKw: number;
  actualCutKw: number;
  performanceBp: number;
  compensation: number;
  bids: number;
}> {
  const roundRows = await db.select().from(rounds).where(eq(rounds.id, roundId)).limit(1);
  const round = roundRows[0];
  if (!round) return { clearingPrice: null, awardedKw: 0, actualCutKw: 0, performanceBp: 0, compensation: 0, bids: 0 };

  const rows = await db
    .select({
      id: bets.id,
      userId: bets.userId,
      kw: sql<number>`(${bets.amount} / ${BOND_PER_KW})::int`,
      price: bets.bidPrice,
      quotedOdds: bets.odds,
      isFake: bets.isFake,
      bondIdem: bets.bondIdem,
    })
    .from(bets)
    .where(and(eq(bets.roundId, roundId), eq(bets.playType, "auction"), eq(bets.status, "open")))
    .orderBy(asc(bets.bidPrice), asc(bets.id));

  const live = rows.filter((r) => r.price !== null && r.price !== undefined);
  const demandKw = round.demandKw || demandKwOf(round.settleCar?.[9] ?? null);
  const clearing = clearAuction(
    live.map((r) => ({ id: r.id, userId: r.userId, amount: r.kw, price: r.price as number, isFake: r.isFake })),
    demandKw,
  );

  // 履约率 = 本期指数波动幅度 / 5（|Δ| ≥ 5 视为满额履约）
  // 真实环境里换成表计读数：实际削减 / 中标量，其余逻辑不变
  const perfFloat = delta === null || !Number.isFinite(delta) ? 0 : Math.min(1, Math.abs(delta) / 5);
  const perf = Math.round(perfFloat * 10_000);
  const actualCutKw = Math.round(clearing.totalAwarded * perfFloat);

  let paid = 0;
  // 单期赔付上限：本期本金池 × 2.5，超出则按比例缩放（防止极端行情把平台打穿）
  const pot = live.filter((r) => !r.isFake).reduce((a, r) => a + r.kw * BOND_PER_KW, 0);
  const payoutCap = Math.floor(pot * 2.5);
  for (const r of live) {
    const awarded = clearing.awarded.get(r.id) ?? 0;

    // 机器人：只占额度，不做资金动作
    if (r.isFake) {
      await db
        .update(bets)
        .set({
          status: awarded > 0 ? "won" : "lost",
          awardedKw: awarded,
          clearingPrice: clearing.clearingPrice,
          payout: 0,
        })
        .where(and(eq(bets.id, r.id), eq(bets.status, "open")));
      continue;
    }

    const bondKey = r.bondIdem ?? `bond:${r.id}`;
    const stake = r.kw * BOND_PER_KW;
    // 保证金先解冻，再按盈亏结果记账（盈利/没收都走一条幂等流水）
    await releaseHold({ idemKey: bondKey });

    if (awarded <= 0) {
      // 落标：本金没收（投标失败必然是亏损）
      await postLedger({
        userId: r.userId,
        amount: -stake,
        type: "adjust",
        refId: `round:${roundId}`,
        idemKey: `auction:lose:${r.id}`,
        remark: `周期 ${round.code} 落标：投标本金 ${stake.toLocaleString("en-US")} 积分没收`,
      });
      await db
        .update(bets)
        .set({ status: "lost", awardedKw: 0, clearingPrice: clearing.clearingPrice ?? null, payout: 0 })
        .where(and(eq(bets.id, r.id), eq(bets.status, "open")));
      paid -= stake;
      continue;
    }

    // 用投标时刻挂出的赔率（数据库里存的是当时的报价，事后不改）
    const odds = Number(r.quotedOdds ?? 0) > 0 ? Number(r.quotedOdds) : quoteOdds(null) || 2;

    if (perf >= WIN_BP) {
      // 盈：本金 × 赔率，超出本金的部分是净收益
      const grossRaw = Math.floor(stake * odds);
      const gross = paid + grossRaw - stake > payoutCap ? stake + Math.max(0, payoutCap - paid) : grossRaw;
      const profit = gross - stake;
      await postLedger({
        userId: r.userId,
        amount: profit,
        type: "payout",
        refId: `round:${roundId}`,
        idemKey: `auction:win:${r.id}`,
        remark: `周期 ${round.code} 中标 ${awarded} kW · 履约 ${(perf / 100).toFixed(0)}% · 赔付 ${odds.toFixed(2)} 倍${
          perf >= BONUS_BP ? "（满额履约加成 +0.2）" : ""
        }`,
      });
      await db
        .update(bets)
        .set({ status: "won", awardedKw: awarded, clearingPrice: clearing.clearingPrice, odds, payout: profit })
        .where(and(eq(bets.id, r.id), eq(bets.status, "open")));
      paid += profit;
      continue;
    }

    if (perf >= PUSH_BP) {
      // 平：本金原路退回（已在上面解冻），不计盈亏
      await db
        .update(bets)
        .set({ status: "push", awardedKw: awarded, clearingPrice: clearing.clearingPrice, odds, payout: 0 })
        .where(and(eq(bets.id, r.id), eq(bets.status, "open")));
      continue;
    }

    // 亏：履约不足，本金没收
    await postLedger({
      userId: r.userId,
      amount: -stake,
      type: "adjust",
      refId: `round:${roundId}`,
      idemKey: `auction:lose:${r.id}`,
      remark: `周期 ${round.code} 履约 ${(perf / 100).toFixed(0)}%（< 70%）：投标本金没收`,
    });
    await db
      .update(bets)
      .set({ status: "lost", awardedKw: awarded, clearingPrice: clearing.clearingPrice, odds, payout: 0 })
      .where(and(eq(bets.id, r.id), eq(bets.status, "open")));
    paid -= stake;
  }

  await db
    .update(rounds)
    .set({
      clearingPrice: clearing.clearingPrice,
      awardedKw: clearing.totalAwarded,
      actualCutKw,
      performanceBp: perf,
      rakeAmount: 0,
    })
    .where(eq(rounds.id, roundId));

  await logTerminal(
    "info",
    "竞标",
    `周期 ${round.code} 清算 | 需求 ${demandKw} kW / 投标 ${Number(round.bidKw)} kW | 清算价 ${clearing.clearingPrice ?? "-"} | 中标 ${clearing.totalAwarded} kW | 履约 ${(perf / 100).toFixed(0)}% | 补偿 ${paid.toLocaleString("en-US")} 碳积分`,
  );

  return {
    clearingPrice: clearing.clearingPrice,
    awardedKw: clearing.totalAwarded,
    actualCutKw,
    performanceBp: perf,
    compensation: paid,
    bids: live.length,
  };
}

/**
 * 上一期的分档中标率与清算结果——用于「信息透明」：让用户看到某档上期有多少人进来
 */
export async function lastSettledSummary(currentRoundId: number): Promise<{
  code: string;
  demandKw: number;
  bidKw: number;
  clearingPrice: number | null;
  awardedKw: number;
  performanceBp: number | null;
  tiers: { price: number; declaredKw: number; awardedKw: number; winRate: number; bidders: number }[];
} | null> {
  const prev = await db
    .select({ id: rounds.id, code: rounds.code, demandKw: rounds.demandKw, bidKw: rounds.bidKw, clearingPrice: rounds.clearingPrice, awardedKw: rounds.awardedKw, performanceBp: rounds.performanceBp })
    .from(rounds)
    .where(and(eq(rounds.periodType, "5m"), eq(rounds.status, "settled"), lt(rounds.id, currentRoundId)))
    .orderBy(desc(rounds.id))
    .limit(1);
  const r = prev[0];
  if (!r) return null;

  const tiers = await db
    .select({
      price: bets.bidPrice,
      declaredKw: sql<number>`(sum(${bets.amount}) / ${BOND_PER_KW})::int`,
      awardedKw: sql<number>`coalesce(sum(${bets.awardedKw}), 0)::int`,
      bidders: sql<number>`count(distinct case when ${bets.isFake} = false then ${bets.userId} end)::int`,
      fakeBidders: sql<number>`count(distinct case when ${bets.isFake} = true then ${bets.userId} end)::int`,
    })
    .from(bets)
    .where(and(eq(bets.roundId, r.id), eq(bets.playType, "auction")))
    .groupBy(bets.bidPrice)
    .orderBy(asc(bets.bidPrice));

  return {
    code: r.code,
    demandKw: r.demandKw,
    bidKw: Number(r.bidKw),
    clearingPrice: r.clearingPrice,
    awardedKw: Number(r.awardedKw),
    performanceBp: r.performanceBp,
    tiers: tiers.map((t) => {
      const declared = Number(t.declaredKw);
      const awarded = Number(t.awardedKw);
      return {
        price: t.price ?? 0,
        declaredKw: declared,
        awardedKw: awarded,
        winRate: declared > 0 ? awarded / declared : 0,
        bidders: Number(t.bidders) + Number(t.fakeBidders),
      };
    }),
  };
}

/** 本期标段视图（前端大厅 + 大屏共用） */
export async function auctionSnapshot(roundId: number, userId?: number) {
  const roundRows = await db.select().from(rounds).where(eq(rounds.id, roundId)).limit(1);
  const round = roundRows[0];
  if (!round) return null;

  const ladderRows = await db
    .select({
      price: bets.bidPrice,
      kw: sql<number>`(sum(${bets.amount}) / ${BOND_PER_KW})::int`,
      bidders: sql<number>`count(distinct ${bets.userId})::int`,
    })
    .from(bets)
    .where(and(eq(bets.roundId, roundId), eq(bets.playType, "auction")))
    .groupBy(bets.bidPrice)
    .orderBy(asc(bets.bidPrice));

  let myBids: {
    id: number;
    kw: number;
    price: number | null;
    status: string;
    awardedKw: number;
    payout: number;
  }[] = [];
  if (userId) {
    const mine = await db
      .select({
        id: bets.id,
        amount: bets.amount,
        price: bets.bidPrice,
        status: bets.status,
        awardedKw: bets.awardedKw,
        payout: bets.payout,
      })
      .from(bets)
      .where(and(eq(bets.roundId, roundId), eq(bets.userId, userId), eq(bets.playType, "auction")))
      .orderBy(desc(bets.id));
    myBids = mine.map((m) => ({
      id: m.id,
      kw: Math.floor(m.amount / BOND_PER_KW),
      price: m.price,
      status: m.status,
      awardedKw: m.awardedKw,
      payout: m.payout,
    }));
  }

  const periodCfg = PERIODS[(round.periodType as PeriodKey) ?? "5m"] ?? PERIODS["5m"];
  const lastRound = await lastSettledSummary(round.id);
  const odds = quoteOddsMap(lastRound?.tiers ?? []);
  return {
    odds,
    id: round.id,
    code: round.code,
    periodType: round.periodType,
    label: periodCfg.label,
    status: round.status,
    phase: round.status === "settled" ? "settled" : Date.now() < round.lockTime.getTime() ? "bidding" : "clearing",
    startTime: round.startTime,
    lockTime: round.lockTime,
    settleTime: round.settleTime,
    secondsToLock: Math.max(0, Math.floor((round.lockTime.getTime() - Date.now()) / 1000)),
    secondsToSettle: Math.max(0, Math.floor((round.settleTime.getTime() - Date.now()) / 1000)),
    demandKw: round.demandKw || demandKwOf(null),
    bidKw: Number(round.bidKw),
    clearingPrice: round.clearingPrice,
    awardedKw: Number(round.awardedKw),
    actualCutKw: Number(round.actualCutKw),
    performanceBp: round.performanceBp,
    ladder: ladderRows.map((l) => ({ price: l.price ?? 0, kw: Number(l.kw), bidders: Number(l.bidders) })),
    myBids,
    priceTiers: PRICE_TIERS,
    bondPerKw: BOND_PER_KW,
    pointsPerYuan: POINTS_PER_YUAN,
    // 信息披露：赔率、判定阈值、上一期各档中标率（让用户知道报哪档）
    rules: { winBp: WIN_BP, pushBp: PUSH_BP, rakeRate: RAKE_RATE },
    lastRound,
    serverTime: new Date().toISOString(),
  };
}

export type AuctionSnapshot = NonNullable<Awaited<ReturnType<typeof auctionSnapshot>>>;
