import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { bets, hostingProducts, hostingSubscriptions, rounds, sectorBets } from "@/db/schema";
import { getConfig } from "./config";
import { PERIODS, PERIOD_KEYS } from "./constants";
import { PLAYS, PLAY_TYPES } from "./plays";
import { dailyBudgetOf, todayCommitted } from "./budget";
import { estimateAnnualPct, hostingPortfolio } from "./hosting";

export { estimateAnnualPct };

/**
 * 投资产品目录（v2 的统一入口）
 *
 * 平台以前只有一个产品（5 分钟二元盘），用户没有选择，也就没有期限结构与风险分层。
 * v2 把产品拆成两层，用同一份目录暴露给前端：
 *   fast    —— 5 个周期的研判维度矩阵（秒~分钟级，L1）
 *   hosting —— 园区节能托管项目（月级，L3）
 * 中间层 L2「连续研判」不是独立产品，而是 fast 的提交方式（chase.ts）。
 */

export type ProductCatalog = Awaited<ReturnType<typeof productCatalog>>;

export async function productCatalog() {
  const cfg = await getConfig();
  const hostingRows = await db.select().from(hostingProducts).orderBy(desc(hostingProducts.id));

  const periods = PERIOD_KEYS.map((key) => {
    const p = PERIODS[key];
    return {
      key,
      label: p.label,
      short: p.short,
      windowSec: p.windowMs / 1000,
      bettingSec: p.bettingSec,
      lockBufferSec: p.lockBufferSec,
      color: p.color,
      minBet: Math.max(cfg.minBet, p.minBet),
      maxBetPerRound: Math.min(cfg.maxBetPerRound, p.maxBetPerRound),
    };
  });

  const plays = PLAY_TYPES.map((type) => {
    const def = PLAYS[type];
    return {
      type,
      label: def.label,
      short: def.short,
      mode: def.mode,
      odds: def.odds,
      rakeRate: def.rakeRate,
      minBet: Math.max(cfg.minBet, def.minBet),
      maxBet: Math.min(cfg.maxBetPerRound, def.maxBet),
      options: def.options,
      description: def.description,
    };
  });

  const hosting = hostingRows.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    siteName: p.siteName,
    tagline: p.tagline,
    riskLevel: p.riskLevel,
    status: p.status,
    targetRatePct: p.targetRateBp / 100,
    investorSharePct: p.investorShareBp / 100,
    termDays: p.termDays,
    minAmount: p.minAmount,
    totalQuota: p.totalQuota,
    raised: p.raised,
    remaining: Math.max(0, p.totalQuota - p.raised),
    progressBp: p.totalQuota > 0 ? Math.floor((p.raised * 10_000) / p.totalQuota) : 0,
    baselineKwhMonth: p.baselineKwhMonth,
    unitPriceFen: p.unitPriceFen,
    /** 预估年化（按目标节能率 × 分成比例 × 12 / 期限，仅作展示，不构成承诺） */
    estimatedAnnualPct: estimateAnnualPct(p.targetRateBp, p.investorShareBp, p.termDays),
  }));

  return {
    generatedAt: new Date().toISOString(),
    riskProfile: {
      maxDailyStake: cfg.maxDailyStake,
      minBet: cfg.minBet,
      maxBetPerRound: cfg.maxBetPerRound,
      rakeRate: cfg.rakeRate,
      settlementRule: cfg.settlementRule,
      disclaimer: "平台内碳积分仅用于记录节能贡献与兑换能效权益，不可提现、不可转让、不具货币属性。",
    },
    periods,
    plays,
    hosting,
  };
}

export async function investorOverview(userId: number) {
  const cfg = await getConfig();
  const committed = await todayCommitted(userId);
  const portfolio = await hostingPortfolio(userId);

  const [fastRows] = await db
    .select({
      stake: sql<number>`coalesce(sum(${bets.amount}),0)::int`,
      payout: sql<number>`coalesce(sum(${bets.payout}),0)::int`,
      count: sql<number>`count(*)::int`,
      won: sql<number>`count(*) filter (where ${bets.status} = 'won')::int`,
      settled: sql<number>`count(*) filter (where ${bets.status} in ('won','lost'))::int`,
    })
    .from(bets)
    .where(eq(bets.userId, userId));

  // 竞标口径：投标量 / 中标量 / 补偿 / 履约（bets.amount 存的是保证金 = kW × 10）
  const [auctionRow] = await db
    .select({
      bidKw: sql<number>`coalesce(sum(${bets.amount}) / 10, 0)::int`,
      awardedKw: sql<number>`coalesce(sum(${bets.awardedKw}), 0)::int`,
      compensation: sql<number>`coalesce(sum(${bets.payout}), 0)::int`,
      bids: sql<number>`count(*)::int`,
      won: sql<number>`count(*) filter (where ${bets.status} = 'won')::int`,
      perfBp: sql<number>`coalesce(round(avg(case when ${bets.status} = 'won' then ${bets.payout} end)), 0)::int`,
    })
    .from(bets)
    .where(and(eq(bets.userId, userId), eq(bets.playType, "auction")));

  // 板块竞标（10 选 5）统计
  const [sectorRow] = await db
    .select({
      bets: sql<number>`count(*)::int`,
      hits: sql<number>`count(*) filter (where ${sectorBets.status} = 'won')::int`,
      staked: sql<number>`coalesce(sum(${sectorBets.stake}), 0)::int`,
      payout: sql<number>`coalesce(sum(${sectorBets.payout}), 0)::int`,
    })
    .from(sectorBets)
    .where(eq(sectorBets.userId, userId));

  const openRows = await db
    .select({
      id: bets.id,
      roundId: bets.roundId,
      playType: bets.playType,
      playKey: bets.playKey,
      amount: bets.amount,
      odds: bets.odds,
      code: rounds.code,
      settleTime: rounds.settleTime,
      // 注单状态（open/won/lost/refunded/absorbed）才是用户关心的；轮次状态另给 roundStatus
      status: bets.status,
      roundStatus: rounds.status,
      payout: bets.payout,
    })
    .from(bets)
    .innerJoin(rounds, eq(rounds.id, bets.roundId))
    .where(eq(bets.userId, userId))
    .orderBy(desc(bets.id))
    .limit(20);

  const profit = Number(fastRows?.payout ?? 0) - Number(fastRows?.stake ?? 0);
  return {
    fast: {
      stake: Number(fastRows?.stake ?? 0),
      payout: Number(fastRows?.payout ?? 0),
      profit,
      bets: Number(fastRows?.count ?? 0),
      winRate: Number(fastRows?.settled ?? 0) > 0 ? Number(fastRows?.won ?? 0) / Number(fastRows?.settled ?? 1) : 0,
    },
    sector: {
      bets: Number(sectorRow?.bets ?? 0),
      hits: Number(sectorRow?.hits ?? 0),
      hitRate: Number(sectorRow?.bets ?? 0) > 0 ? Number(sectorRow?.hits ?? 0) / Number(sectorRow?.bets ?? 1) : 0,
      staked: Number(sectorRow?.staked ?? 0),
      payout: Number(sectorRow?.payout ?? 0),
      net: Number(sectorRow?.payout ?? 0) - Number(sectorRow?.staked ?? 0),
    },
    auction: {
      bidKw: Number(auctionRow?.bidKw ?? 0),
      awardedKw: Number(auctionRow?.awardedKw ?? 0),
      compensation: Number(auctionRow?.compensation ?? 0),
      bids: Number(auctionRow?.bids ?? 0),
      won: Number(auctionRow?.won ?? 0),
      awardRate: Number(auctionRow?.bids ?? 0) > 0 ? Number(auctionRow?.won ?? 0) / Number(auctionRow?.bids ?? 1) : 0,
      avgCompensation: Number(auctionRow?.perfBp ?? 0),
    },
    hosting: {
      principalLocked: portfolio.principalLocked,
      totalYield: portfolio.totalYield,
      activeCount: portfolio.activeCount,
      subscriptions: portfolio.subscriptions,
    },
    budget: {
      limit: cfg.maxDailyStake,
      used: committed.total,
      remaining: Math.max(0, cfg.maxDailyStake - committed.total),
      staked: committed.staked,
      subscribed: committed.subscribed,
    },
    recentBets: openRows,
  };
}

/** 维度参与度快照：本期各维度的参与份额与命中激励倍数 */
export async function playStats(roundId: number) {
  const rows = await db
    .select({
      playType: bets.playType,
      stake: sql<number>`coalesce(sum(${bets.amount}),0)::int`,
      count: sql<number>`count(*)::int`,
      players: sql<number>`count(distinct ${bets.userId})::int`,
    })
    .from(bets)
    .where(eq(bets.roundId, roundId))
    .groupBy(bets.playType);
  return rows.map((r) => ({
    playType: r.playType,
    label: PLAYS[r.playType as keyof typeof PLAYS]?.label ?? r.playType,
    stake: Number(r.stake),
    count: Number(r.count),
    players: Number(r.players),
  }));
}

/** 托管认购前的额度校验（订阅接口用，和快频共用日预算） */
export async function hostingBudgetCheck(userId: number, amount: number) {
  const cfg = await getConfig();
  return dailyBudgetOf(userId, amount, cfg.maxDailyStake);
}

export async function subscribedToday(userId: number) {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${hostingSubscriptions.amount}),0)::int` })
    .from(hostingSubscriptions)
    .where(eq(hostingSubscriptions.userId, userId));
  return Number(row?.total ?? 0);
}
