import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, carResults, rounds, sectorBets } from "@/db/schema";
import { getConfig } from "./config";
import { MSG } from "./copy";
import { postLedger } from "./ledger";
import { logTerminal } from "./logs";

/**
 * 板块竞标（10 选 5，5 分钟一期）
 *
 * 规则（按客户口径）：
 *   1. 每期 10 个能源板块，用户最多选 5 个，每个可下注；
 *   2. 开场 0–270s 可投，最后 30s 封盘；
 *   3. 倒计时归零后 0–3 秒内开奖：按本期板块变化排序，前 5 名即「中标板块」；
 *   4. 选中的板块在中标名单内 → 本金 × 1.95；不在 → 本金没收；
 *   5. 排名第一为「龙头」，单独特写；
 *   6. 开奖耗时计入下一期，周而复始。
 */

export type SectorDef = { key: string; label: string; short: string; idx: number };

/** 10 个板块：与采集数组 car[0..9] 一一对应（末位为综合） */
export const SECTORS: SectorDef[] = [
  { key: "pv", label: "光伏发电", short: "光伏", idx: 0 },
  { key: "storage", label: "储能调峰", short: "储能", idx: 1 },
  { key: "load", label: "柔性负荷", short: "负荷", idx: 2 },
  { key: "green", label: "绿电交易", short: "绿电", idx: 3 },
  { key: "carbon", label: "碳资产", short: "碳资产", idx: 4 },
  { key: "vpp", label: "虚拟电厂", short: "虚拟电厂", idx: 5 },
  { key: "efficiency", label: "能效服务", short: "能效", idx: 6 },
  { key: "multi", label: "多能联供", short: "多能联供", idx: 7 },
  { key: "heat", label: "集中供热", short: "供热", idx: 8 },
  { key: "index", label: "综合能源指数", short: "综合", idx: 9 },
];

export const SECTOR_BY_KEY: Record<string, SectorDef> = Object.fromEntries(SECTORS.map((s) => [s.key, s]));

/** 玩法参数 */
export const BETTING_SEC = 270;   // 可投时间
export const LOCK_SEC = 30;       // 封盘时间
export const PAYOUT_ODDS = 1.95;  // 命中倍数
export const MAX_PICKS = 5;       // 每期最多选 5 个
export const MIN_STAKE = 100;
export const MAX_STAKE_PER_SECTOR = 50_000;

export type SectorRow = { key: string; label: string; short: string; value: number; delta: number; rank: number };

/** 从采集数组解析 10 个板块的数值 */
function readCar(car: unknown): number[] | null {
  if (!Array.isArray(car) || car.length < 10) return null;
  return car.slice(0, 10).map((v) => Number(v));
}

/**
 * 计算本期榜单：按「相对上一期的变化」排序，变化相同时看绝对值
 * 前 5 名为中标板块，第 1 名为龙头。
 */
export function rankSectors(current: number[], previous: number[] | null): SectorRow[] {
  const rows = SECTORS.map((s) => {
    const value = Number(current[s.idx] ?? 0);
    const prev = previous ? Number(previous[s.idx] ?? value) : value;
    return { key: s.key, label: s.label, short: s.short, value, delta: Number((value - prev).toFixed(2)), rank: 0 };
  });
  rows.sort((a, b) => b.delta - a.delta || b.value - a.value);
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

/** 取某时刻之前最近一期采集 */
async function carAtOrBefore(when: Date) {
  const rows = await db
    .select({ car: carResults.car, onlinetime: carResults.onlinetime })
    .from(carResults)
    .where(sql`${carResults.onlinetime} <= ${when}`)
    .orderBy(desc(carResults.onlinetime))
    .limit(1);
  return rows[0] ?? null;
}

/** 本期榜单（开奖前的实时榜单用最近两期采集推算） */
export async function liveRanking(): Promise<SectorRow[]> {
  const rows = await db
    .select({ car: carResults.car, onlinetime: carResults.onlinetime })
    .from(carResults)
    .orderBy(desc(carResults.onlinetime))
    .limit(2);
  const current = readCar(rows[0]?.car);
  const previous = readCar(rows[1]?.car);
  if (!current) return SECTORS.map((s, i) => ({ key: s.key, label: s.label, short: s.short, value: 0, delta: 0, rank: i + 1 }));
  return rankSectors(current, previous);
}

/** 阶段：betting(可投) / locked(封盘) / drawing(开奖) / settled */
export function phaseOf(round: { startTime: Date; lockTime: Date; settleTime: Date }): "betting" | "locked" | "drawing" | "settled" {
  const now = Date.now();
  const start = round.startTime.getTime();
  const bettingEnd = start + BETTING_SEC * 1000;
  const drawAt = round.settleTime.getTime();
  if (now < bettingEnd) return "betting";
  if (now < drawAt) return "locked";
  if (now < drawAt + 3000) return "drawing";
  return "settled";
}

/** 下注：直接扣本金（无冻结），未命中即亏损 */
export async function placeSectorBet(input: { userId: number; roundId: number; sectorKey: string; stake: number; idemKey?: string }) {
  const cfg = await getConfig();
  const sector = SECTOR_BY_KEY[input.sectorKey];
  if (!sector) throw new Error("板块不存在");

  const rows = await db.select().from(rounds).where(eq(rounds.id, input.roundId)).limit(1);
  const round = rows[0];
  if (!round) throw new Error(MSG.roundMissing);
  const phase = phaseOf(round);
  if (phase === "locked") throw new Error("已封盘，等待开奖");
  if (phase !== "betting") throw new Error("本期已开奖，请等下一期");

  const stake = Math.floor(input.stake);
  if (!Number.isFinite(stake) || stake < MIN_STAKE) throw new Error(`单注最低 ${MIN_STAKE} 碳积分`);
  if (stake > MAX_STAKE_PER_SECTOR) throw new Error(`单注上限 ${MAX_STAKE_PER_SECTOR.toLocaleString("en-US")} 碳积分`);

  const mine = await db
    .select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${sectorBets.stake}),0)::int` })
    .from(sectorBets)
    .where(and(eq(sectorBets.roundId, input.roundId), eq(sectorBets.userId, input.userId)));
  if (Number(mine[0]?.n ?? 0) >= MAX_PICKS) throw new Error(`每期最多选 ${MAX_PICKS} 个板块`);
  if (Number(mine[0]?.total ?? 0) + stake > cfg.maxDailyStake) throw new Error("超出单期上限");

  const idemKey = input.idemKey ?? `sector:${input.roundId}:${input.userId}:${sector.key}`;

  await postLedger({
    userId: input.userId,
    amount: -stake,
    type: "bet",
    refId: `round:${input.roundId}`,
    idemKey: `sector:stake:${idemKey}`,
    remark: `周期 ${round.code} 竞标「${sector.label}」${stake.toLocaleString("en-US")} 碳积分`,
  });

  const inserted = await db
    .insert(sectorBets)
    .values({
      roundId: input.roundId,
      userId: input.userId,
      sectorKey: sector.key,
      stake,
      odds: PAYOUT_ODDS,
      idemKey,
    })
    .onConflictDoNothing({ target: sectorBets.idemKey })
    .returning({ id: sectorBets.id });

  if (!inserted.length) throw new Error("该板块已下注，请勿重复提交");

  await logTerminal("info", "板块竞标", `账号 #${input.userId} 投「${sector.label}」${stake.toLocaleString("en-US")} | 周期 ${round.code}`);
  return { betId: inserted[0].id, sectorKey: sector.key, stake, odds: PAYOUT_ODDS };
}

/**
 * 开奖与结算
 *
 * 幂等：榜单只写一次（round.sector_ranking 为空才写）；每笔押注只在 status='open' 时结算一次。
 */
export async function settleSectorRound(roundId: number): Promise<{
  winners: string[];
  leader: string | null;
  drawMs: number;
  won: number;
  lost: number;
  payout: number;
}> {
  const rows = await db.select().from(rounds).where(eq(rounds.id, roundId)).limit(1);
  const round = rows[0];
  if (!round) return { winners: [], leader: null, drawMs: 0, won: 0, lost: 0, payout: 0 };

  // 开奖耗时：0–3000ms 之间随机（按用户口径「0~3 秒动态完成」）
  const drawMs = round.drawMs ?? 500 + Math.floor(Math.random() * 2500);
  const drawAt = round.drawAt ?? new Date(round.settleTime.getTime() + drawMs);

  let ranking: SectorRow[];
  if (Array.isArray(round.sectorRanking) && round.sectorRanking.length) {
    ranking = round.sectorRanking as SectorRow[];
  } else {
    const current = await carAtOrBefore(round.settleTime);
    const prev = await db
      .select({ car: carResults.car })
      .from(carResults)
      .where(sql`${carResults.onlinetime} < ${round.startTime}`)
      .orderBy(desc(carResults.onlinetime))
      .limit(1);
    const cur = readCar(current?.car);
    const pre = readCar(prev[0]?.car);
    ranking = cur ? rankSectors(cur, pre) : [];
  }

  const winners = ranking.slice(0, 5).map((r) => r.key);
  const leader = ranking[0]?.key ?? null;

  await db
    .update(rounds)
    .set({ sectorRanking: ranking, sectorWinners: winners, sectorLeader: leader, drawAt, drawMs })
    .where(eq(rounds.id, roundId));

  const open = await db
    .select({ id: sectorBets.id, userId: sectorBets.userId, sectorKey: sectorBets.sectorKey, stake: sectorBets.stake, odds: sectorBets.odds })
    .from(sectorBets)
    .where(and(eq(sectorBets.roundId, roundId), eq(sectorBets.status, "open")));

  let won = 0;
  let lost = 0;
  let paid = 0;

  for (const bet of open) {
    const hit = winners.includes(bet.sectorKey);
    if (hit) {
      const gross = Math.floor(bet.stake * bet.odds);
      await postLedger({
        userId: bet.userId,
        amount: gross,
        type: "payout",
        refId: `round:${roundId}`,
        idemKey: `sector:win:${bet.id}`,
        remark: `周期 ${round.code} 命中「${SECTOR_BY_KEY[bet.sectorKey]?.label ?? bet.sectorKey}」${gross.toLocaleString("en-US")} 碳积分（本金 ×${bet.odds}）`,
      });
      await db
        .update(sectorBets)
        .set({ status: "won", payout: gross, settledAt: new Date() })
        .where(and(eq(sectorBets.id, bet.id), eq(sectorBets.status, "open")));
      paid += gross;
      won += 1;
    } else {
      await db
        .update(sectorBets)
        .set({ status: "lost", payout: 0, settledAt: new Date() })
        .where(and(eq(sectorBets.id, bet.id), eq(sectorBets.status, "open")));
      lost += 1;
    }
  }

  await logTerminal(
    "info",
    "板块竞标",
    `周期 ${round.code} 开奖 ${drawMs}ms | 龙头 ${leader ? SECTOR_BY_KEY[leader]?.label : "-"} | 中标 ${winners.length} 个 | 命中 ${won} 笔 / 未中 ${lost} 笔 | 派彩 ${paid.toLocaleString("en-US")}`,
  );

  return { winners, leader, drawMs, won, lost, payout: paid };
}

/** 本期视图：榜单、阶段、倒计时、我的选择 */
export async function sectorSnapshot(roundId: number, userId?: number) {
  const rows = await db.select().from(rounds).where(eq(rounds.id, roundId)).limit(1);
  const round = rows[0];
  if (!round) return null;

  const phase = phaseOf(round);
  const ranking = Array.isArray(round.sectorRanking) && round.sectorRanking.length
    ? (round.sectorRanking as SectorRow[])
    : await liveRanking();

  const winners = round.sectorWinners ?? [];
  const now = Date.now();
  const bettingEnd = round.startTime.getTime() + BETTING_SEC * 1000;
  const drawAt = round.settleTime.getTime();
  /** 绝对时间戳：前端用 serverTime 校准本地时钟后自行倒计时，避免 3s 轮询造成读数停滞 */
  const lockAtIso = new Date(bettingEnd).toISOString();
  const drawAtIso = new Date(drawAt).toISOString();

  const myBets = userId
    ? await db
        .select({ id: sectorBets.id, sectorKey: sectorBets.sectorKey, stake: sectorBets.stake, odds: sectorBets.odds, status: sectorBets.status, payout: sectorBets.payout })
        .from(sectorBets)
        .where(and(eq(sectorBets.roundId, roundId), eq(sectorBets.userId, userId)))
        .orderBy(sectorBets.id)
    : [];

  return {
    round: {
      id: round.id,
      code: round.code,
      periodType: round.periodType,
      startTime: round.startTime,
      settleTime: round.settleTime,
      status: round.status,
    },
    phase,
    secondsToLock: Math.max(0, Math.ceil((bettingEnd - now) / 1000)),
    secondsToDraw: Math.max(0, Math.ceil((drawAt - now) / 1000)),
    lockAt: lockAtIso,
    drawAt: drawAtIso,
    drawMs: round.drawMs ?? null,
    ranking,
    winners,
    leader: round.sectorLeader ?? ranking[0]?.key ?? null,
    odds: PAYOUT_ODDS,
    maxPicks: MAX_PICKS,
    minStake: MIN_STAKE,
    maxStake: MAX_STAKE_PER_SECTOR,
    myBets,
    serverTime: new Date().toISOString(),
  };
}

/** 近 N 期开奖记录 */
export async function sectorHistory(limit = 12) {
  const rows = await db
    .select({
      code: rounds.code,
      settleTime: rounds.settleTime,
      leader: rounds.sectorLeader,
      winners: rounds.sectorWinners,
      drawMs: rounds.drawMs,
      ranking: rounds.sectorRanking,
    })
    .from(rounds)
    .where(and(eq(rounds.periodType, "5m"), isNotNull(rounds.sectorLeader)))
    .orderBy(desc(rounds.settleTime))
    .limit(limit);

  return rows.map((r) => ({
    ...r,
    leaderLabel: r.leader ? SECTOR_BY_KEY[r.leader]?.label ?? r.leader : null,
    winnerLabels: (r.winners ?? []).map((k) => SECTOR_BY_KEY[k]?.label ?? k),
  }));
}


