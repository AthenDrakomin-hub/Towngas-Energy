import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { rounds, sectorBets } from "@/db/schema";
import { getConfig } from "./config";
import { MSG } from "./copy";
import { postLedger } from "./ledger";
import { logTerminal } from "./logs";

/**
 * 板块竞标（10 选 5，5 分钟一期）
 *
 * 业务规则：
 *   1. 每期 10 个能源板块，只开出 1 个中标板块（后台预设 1 个优先，否则随机抽 1 个）；
 *   2. 每期每人只提交 1 张竞标单，可选 1–5 个板块，每选 1 个板块占用 1 份份额；
 *   3. 所选板块包含本期唯一中标板块 → 整单中标，全部选中板块按同一倍数结算；
 *      未包含 → 整单未中标，全部参与份额不返还；
 *   4. 选中越少倍数越高（选中 1–5 个对应倍数 9.75 / 4.875 / 3.25 / 2.4375 / 1.95），
 *      每份份额的期望返还保持一致：选中 k 个时单份中标返还 = 9.75 × 份额；
 *   5. 榜单只用于展示，不参与开奖计算。
 */

export type SectorDef = { key: string; label: string; short: string; idx: number };

export const SECTORS: SectorDef[] = [
  { key: "pv", label: "分布式光伏", short: "光伏", idx: 0 },
  { key: "storage", label: "新型储能", short: "储能", idx: 1 },
  { key: "load", label: "充换电与柔性负荷", short: "充换电", idx: 2 },
  { key: "green", label: "绿电交易", short: "绿电", idx: 3 },
  { key: "carbon", label: "碳资产管理", short: "碳资产", idx: 4 },
  { key: "vpp", label: "虚拟电厂", short: "虚拟电厂", idx: 5 },
  { key: "efficiency", label: "能效管理", short: "能效", idx: 6 },
  { key: "multi", label: "多能联供", short: "多能联供", idx: 7 },
  { key: "heat", label: "区域供热", short: "供热", idx: 8 },
  { key: "index", label: "综合能源指数", short: "综合", idx: 9 },
];

export const SECTOR_BY_KEY: Record<string, SectorDef> = Object.fromEntries(SECTORS.map((s) => [s.key, s]));

/** 玩法参数 */
export const BETTING_SEC = 270; // 可投时间
export const LOCK_SEC = 30; // 封盘时间
export const PAYOUT_ODDS = 1.95; // 选满 5 个时的中标倍数（保持兼容）
export const MAX_PICKS = 5; // 每期最多选 5 个
export const MIN_STAKE = 100;
export const MAX_STAKE_PER_SECTOR = 50_000;
/** 每份份额的固定返还基准：选中 k 个时倍数为 9.75 / k */
export const TOTAL_RETURN_UNIT = PAYOUT_ODDS * MAX_PICKS;

/** 按选中板块数量计算中标倍数（单张竞标单整体倍数） */
export function oddsForPickCount(count: number): number {
  const k = Math.max(1, Math.min(MAX_PICKS, Math.floor(count)));
  return Math.round((TOTAL_RETURN_UNIT / k) * 10000) / 10000;
}

export const ODDS_BY_PICKS: Record<number, number> = {
  1: oddsForPickCount(1),
  2: oddsForPickCount(2),
  3: oddsForPickCount(3),
  4: oddsForPickCount(4),
  5: oddsForPickCount(5),
};

export type SectorRow = { key: string; label: string; short: string; value: number; delta: number; rank: number };

/** 保留给旧测试与展示：按变化值排序（当前开奖不再依赖它） */
export function rankSectors(current: number[], previous: number[] | null): SectorRow[] {
  const rows = SECTORS.map((s) => {
    const value = Number(current[s.idx] ?? 0);
    const prev = previous ? Number(previous[s.idx] ?? value) : value;
    return { key: s.key, label: s.label, short: s.short, value, delta: Number((value - prev).toFixed(2)), rank: 0 };
  });
  rows.sort((a, b) => b.delta - a.delta || b.value - a.value);
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

function shuffled<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 每期随机开出 1 个中标板块（返回单元素数组以兼容既有轮次字段） */
export function pickRandomSectorWinners(): string[] {
  return shuffled(SECTORS.map((s) => s.key)).slice(0, 1);
}

/** 构造展示用榜单：第 1 名为本期唯一中标/领先，其余随机排列；数值仅作展示 */
function buildRanking(preferredWinner?: string[]): SectorRow[] {
  const preset = (preferredWinner ?? []).filter((key) => Boolean(SECTOR_BY_KEY[key]));
  const winner = preset.length >= 1 ? preset[0] : pickRandomSectorWinners()[0];
  const rest = shuffled(SECTORS.filter((s) => s.key !== winner).map((s) => s.key));
  return [winner, ...rest].map((key, i) => {
    const def = SECTOR_BY_KEY[key];
    const win = i === 0;
    const delta = win
      ? Number((0.6 + Math.random() * 2.4).toFixed(2))
      : Number((-0.2 - Math.random() * 2.2).toFixed(2));
    const value = Math.round((70 + Math.random() * 25) * 10) / 10;
    return { key, label: def.label, short: def.short, value, delta, rank: i + 1 };
  });
}

/** 阶段：betting(可投) / locked(封盘) / drawing(开奖) / settled */
export function phaseOf(round: { startTime: Date; lockTime: Date; settleTime: Date; status?: string }): "betting" | "locked" | "drawing" | "settled" {
  if (round.status === "settled" || round.status === "cancelled") return "settled";
  if (round.status === "locked") return "locked";
  const now = Date.now();
  const start = round.startTime.getTime();
  const bettingEnd = start + BETTING_SEC * 1000;
  const drawAt = round.settleTime.getTime();
  if (now < bettingEnd) return "betting";
  if (now < drawAt) return "locked";
  if (now < drawAt + 3000) return "drawing";
  return "settled";
}

/**
 * 提交一张竞标单：每期每人只能提交 1 单，可选 1–5 个板块，每个板块各占 1 份份额。
 * 中奖条件：选中的板块集合中包含本期唯一中标板块 → 整单全部板块中标。
 */
export async function placeSectorTicket(input: {
  userId: number;
  roundId: number;
  sectorKeys: string[];
  stake: number;
  idemKey?: string;
}) {
  const cfg = await getConfig();
  const keys = Array.from(new Set((input.sectorKeys ?? []).map((k) => String(k))));
  if (keys.length < 1 || keys.length > MAX_PICKS) throw new Error(`请选择 1–${MAX_PICKS} 个板块`);
  const invalid = keys.find((k) => !SECTOR_BY_KEY[k]);
  if (invalid) throw new Error("板块不存在");

  const rows = await db.select().from(rounds).where(eq(rounds.id, input.roundId)).limit(1);
  const round = rows[0];
  if (!round) throw new Error(MSG.roundMissing);
  const phase = phaseOf(round);
  if (phase === "locked") throw new Error("已封盘，等待结果公布");
  if (phase !== "betting") throw new Error("本期已公布结果，请等下一期");

  const stake = Math.floor(input.stake);
  if (!Number.isFinite(stake) || stake < MIN_STAKE) throw new Error(`单份最低 ${MIN_STAKE} 账户额度`);
  if (stake > MAX_STAKE_PER_SECTOR) throw new Error(`单份上限 ${MAX_STAKE_PER_SECTOR.toLocaleString("en-US")} 账户额度`);

  const existing = await db
    .select({ id: sectorBets.id })
    .from(sectorBets)
    .where(and(eq(sectorBets.roundId, input.roundId), eq(sectorBets.userId, input.userId)))
    .limit(1);
  if (existing.length) throw new Error("本期已提交过竞标，请勿重复提交");

  const totalStake = stake * keys.length;
  if (totalStake > cfg.maxDailyStake) throw new Error("超出单期上限");

  const odds = oddsForPickCount(keys.length);
  const labels = keys.map((k) => SECTOR_BY_KEY[k].label).join("、");
  const stakePost = await postLedger({
    userId: input.userId,
    amount: -totalStake,
    type: "bet",
    refId: `round:${input.roundId}`,
    idemKey: `sector:ticket:stake:${input.roundId}:${input.userId}`,
    remark: `周期 ${round.code} 竞标「${labels}」合计 ${totalStake.toLocaleString("en-US")} 账户额度（选 ${keys.length} 个 · 倍数 ×${odds}）`,
  });
  if (!stakePost.applied) throw new Error("本期已提交过竞标，请勿重复提交");

  try {
    await db.transaction(async (tx) => {
      for (const key of keys) {
        await tx.insert(sectorBets).values({
          roundId: input.roundId,
          userId: input.userId,
          sectorKey: key,
          stake,
          odds,
          idemKey: `sector:${input.roundId}:${input.userId}:${key}`,
        });
      }
    });
  } catch (err) {
    await postLedger({
      userId: input.userId,
      amount: totalStake,
      type: "refund",
      refId: `round:${input.roundId}`,
      idemKey: `sector:ticket:refund:${input.roundId}:${input.userId}`,
      remark: `周期 ${round.code} 竞标提交失败，退回参与份额`,
    });
    throw err;
  }

  await logTerminal(
    "info",
    "板块竞标",
    `账号 #${input.userId} 提交 ${keys.length} 选竞标「${labels}」每份 ${stake.toLocaleString("en-US")}，合计 ${totalStake.toLocaleString("en-US")} | 周期 ${round.code} | 倍数 ×${odds}`,
  );
  return {
    sectorKeys: keys,
    stake,
    count: keys.length,
    totalStake,
    odds,
    oddsByPicks: ODDS_BY_PICKS,
  };
}

/**
 * 开奖与结算（每期唯一中标结果）
 *
 * 后台预设第 1 个合法板块优先；否则从 10 个板块里随机抽 1 个作为唯一中标板块。
 * 同一用户本期所有选中板块视为一张竞标单：
 *   中标板块 ∈ 所选集合 → 整单所有行 status=won，合计派彩 = floor(总份额 × 9.75 / 选中数)；
 *   否则 → 整单所有行 status=lost，派彩 0。
 * 幂等：每笔押注只在 status='open' 时结算一次。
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

  const drawMs = round.drawMs ?? 500 + Math.floor(Math.random() * 2500);
  const drawAt = round.drawAt ?? new Date(round.settleTime.getTime() + drawMs);

  const preset = Array.isArray(round.sectorWinners)
    ? (round.sectorWinners as string[]).filter((key) => Boolean(SECTOR_BY_KEY[key]))
    : [];
  const winner = preset.length >= 1 ? preset[0] : pickRandomSectorWinners()[0];
  const winners = [winner];
  const ranking = buildRanking(winners);
  const leader = winner ?? null;

  await db
    .update(rounds)
    .set({ sectorRanking: ranking, sectorWinners: winners, sectorLeader: leader, drawAt, drawMs })
    .where(eq(rounds.id, roundId));

  const open = await db
    .select({ id: sectorBets.id, userId: sectorBets.userId, sectorKey: sectorBets.sectorKey, stake: sectorBets.stake })
    .from(sectorBets)
    .where(and(eq(sectorBets.roundId, roundId), eq(sectorBets.status, "open")));

  const byUser = new Map<number, typeof open>();
  for (const bet of open) {
    const list = byUser.get(bet.userId) ?? [];
    list.push(bet);
    byUser.set(bet.userId, list);
  }

  let won = 0;
  let lost = 0;
  let paid = 0;
  const settledAt = new Date();

  for (const [userId, bets] of byUser) {
    const count = Math.min(MAX_PICKS, Math.max(1, bets.length));
    const multiplier = oddsForPickCount(count);
    const totalStake = bets.reduce((sum, b) => sum + b.stake, 0);
    const hit = bets.some((b) => b.sectorKey === winner);

    if (hit) {
      const gross = Math.floor((totalStake * TOTAL_RETURN_UNIT) / count);
      const label = SECTOR_BY_KEY[winner]?.label ?? winner;
      await postLedger({
        userId,
        amount: gross,
        type: "payout",
        refId: `round:${roundId}`,
        idemKey: `sector:ticket:win:${roundId}:${userId}`,
        remark: `周期 ${round.code} 中标「${label}」竞标激励 ${gross.toLocaleString("en-US")} 账户额度（选 ${count} 个 · 倍数 ×${multiplier}）`,
      });

      let remaining = gross;
      for (let i = 0; i < bets.length; i += 1) {
        const bet = bets[i];
        const share = i === bets.length - 1 ? remaining : Math.floor((bet.stake * gross) / Math.max(1, totalStake));
        remaining -= share;
        await db
          .update(sectorBets)
          .set({ status: "won", payout: share, odds: multiplier, settledAt })
          .where(and(eq(sectorBets.id, bet.id), eq(sectorBets.status, "open")));
      }
      paid += gross;
      won += 1;
    } else {
      for (const bet of bets) {
        await db
          .update(sectorBets)
          .set({ status: "lost", payout: 0, odds: multiplier, settledAt })
          .where(and(eq(sectorBets.id, bet.id), eq(sectorBets.status, "open")));
      }
      lost += 1;
    }
  }

  await logTerminal(
    "info",
    "板块竞标",
    `周期 ${round.code} 结果公布 ${drawMs}ms | 唯一中标 ${leader ? SECTOR_BY_KEY[leader]?.label : "-"} | 中标单 ${won} / 未中标单 ${lost} | 派彩 ${paid.toLocaleString("en-US")}`,
  );

  return { winners, leader, drawMs, won, lost, payout: paid };
}

/** 本期视图：榜单、阶段、倒计时、我的选择 */
export async function sectorSnapshot(roundId: number, userId?: number) {
  const rows = await db.select().from(rounds).where(eq(rounds.id, roundId)).limit(1);
  const round = rows[0];
  if (!round) return null;

  const phase = phaseOf(round);
  let ranking: SectorRow[];
  if (Array.isArray(round.sectorRanking) && round.sectorRanking.length) {
    ranking = round.sectorRanking as SectorRow[];
  } else {
    ranking = buildRanking();
    await db.update(rounds).set({ sectorRanking: ranking }).where(eq(rounds.id, roundId));
  }

  // 结果公布前不向客户端暴露预设的中标板块
  const winners = phase === "settled" || phase === "drawing" ? (round.sectorWinners ?? []).slice(0, 1) : [];
  const now = Date.now();
  const bettingEnd = round.startTime.getTime() + BETTING_SEC * 1000;
  const drawAt = round.settleTime.getTime();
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
    leader: round.sectorLeader ?? winners[0] ?? ranking[0]?.key ?? null,
    odds: PAYOUT_ODDS,
    oddsByPicks: ODDS_BY_PICKS,
    maxPicks: MAX_PICKS,
    minStake: MIN_STAKE,
    maxStake: MAX_STAKE_PER_SECTOR,
    myBets,
    serverTime: new Date().toISOString(),
  };
}

/** 近 N 期结果记录 */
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
    winners: (r.winners ?? []).slice(0, 1),
    leaderLabel: r.leader ? SECTOR_BY_KEY[r.leader]?.label ?? r.leader : null,
    winnerLabels: (r.winners ?? []).slice(0, 1).map((k) => SECTOR_BY_KEY[k]?.label ?? k),
  }));
}
