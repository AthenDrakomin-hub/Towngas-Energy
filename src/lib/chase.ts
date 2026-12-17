import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { db } from "@/db";
import { bets, chasePlanItems, chasePlans, rounds } from "@/db/schema";
import { PERIODS, type PeriodKey } from "./constants";
import type { PlatformConfig } from "./config";
import { getAvailable } from "./ledger";
import { logTerminal } from "./logs";

/**
 * 连续研判计划（原「追号」）——RoundEngine 的「指令源」，不是第二条提交通道。
 *
 * 铁律：
 *   1. 本模块⛔ 不写 bets、⛔ 不写 accounts、⛔ 不碰 rounds 的激励池字段。
 *      落注一律回调 RoundEngine.placeBet（注入 deps.placeBet），由它做余额、日限额、
 *      冷静期、影子封禁、激励池累计的全部校验。
 *   2. 幂等靠数据库约束：(plan_id, seq) 唯一。同一期只可能被 claim 一次，
 *      多实例 / 重复 tick / 崩溃重试都不会二次扣款。
 *   3. 失败不回滚已扣款：item 状态即真相，plan.executedPeriods 单调递增，
 *      卡住的计划只会停在 failed，不会无限重试。
 */

export type ChaseMultiplierPolicy = "flat" | "martingale" | "fibonacci";
export type ChaseSide = "up" | "down";
export type ChaseStatus = "active" | "paused" | "won_stop" | "completed" | "stopped" | "failed";

export const CHASE_MIN_PERIODS = 1;
export const CHASE_MAX_PERIODS = 200;
/** 距截止不足该时长不再提交：避免「刚提交就截止」，也避免落在结算中的周期上 */
export const CHASE_TAIL_GUARD_MS = 20_000;
/** 单次 tick 最多推进多少个计划，防止引擎心跳被连续研判拖慢 */
export const CHASE_BATCH = 20;

const FIB = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987];

/** 第 seq 期应落多少份额（纯函数，可单测，永不读写库） */
export function chaseStakeAt(
  policy: ChaseMultiplierPolicy,
  baseAmount: number,
  seq: number,
  cap = Number.MAX_SAFE_INTEGER,
): number {
  const base = Math.max(1, Math.floor(baseAmount));
  const n = Math.max(1, Math.floor(seq));
  let raw: number;
  if (policy === "martingale") raw = base * 2 ** (n - 1);
  else if (policy === "fibonacci") raw = base * (FIB[n - 1] ?? FIB[FIB.length - 1] * 2 ** (n - FIB.length));
  else raw = base;
  return Math.max(1, Math.min(Math.floor(raw), Math.floor(cap)));
}

/** 计划总额预估（展示用：用户确认连续研判前必须看到这个数） */
export function chaseBudget(policy: ChaseMultiplierPolicy, baseAmount: number, totalPeriods: number, cap: number): number {
  let sum = 0;
  for (let seq = 1; seq <= totalPeriods; seq += 1) sum += chaseStakeAt(policy, baseAmount, seq, cap);
  return sum;
}

export type CreateChaseInput = {
  userId: number;
  side: ChaseSide;
  baseAmount: number;
  totalPeriods: number;
  periodType?: PeriodKey;
  multiplierPolicy?: ChaseMultiplierPolicy;
  stopOnWin?: boolean;
  note?: string;
};

export async function createChasePlan(input: CreateChaseInput) {
  const periodType = input.periodType ?? "5m";
  const periodCfg = PERIODS[periodType];
  if (!periodCfg) throw new Error("周期类型无效");
  if (input.side !== "up" && input.side !== "down") throw new Error("方向只能是 up / down");
  const baseAmount = Math.floor(input.baseAmount);
  if (!Number.isFinite(baseAmount) || baseAmount < periodCfg.minBet) {
    throw new Error(`单期份额不得低于 ${periodCfg.minBet} 账户额度`);
  }
  const totalPeriods = Math.floor(input.totalPeriods);
  if (totalPeriods < CHASE_MIN_PERIODS || totalPeriods > CHASE_MAX_PERIODS) {
    throw new Error(`连续研判期数需在 ${CHASE_MIN_PERIODS}~${CHASE_MAX_PERIODS} 之间`);
  }
  const policy: ChaseMultiplierPolicy = input.multiplierPolicy ?? "flat";
  if (!["flat", "martingale", "fibonacci"].includes(policy)) throw new Error("份额策略无效");

  const firstStake = chaseStakeAt(policy, baseAmount, 1, periodCfg.maxBetPerRound);
  if (firstStake > periodCfg.maxBetPerRound) throw new Error(`单期份额不得超过 ${periodCfg.maxBetPerRound} 账户额度`);

  const inserted = await db
    .insert(chasePlans)
    .values({
      userId: input.userId,
      periodType,
      side: input.side,
      baseAmount,
      multiplierPolicy: policy,
      totalPeriods,
      stopOnWin: input.stopOnWin ?? true,
      note: input.note?.slice(0, 200) ?? "",
    })
    .returning({ id: chasePlans.id });

  const planId = inserted[0]?.id ?? 0;
  await logTerminal(
    "info",
    "连续研判",
    `节点 #${input.userId} 建立连续研判计划 #${planId} | ${periodCfg.label} | ${input.side === "up" ? "上行" : "下行"} × ${totalPeriods} 期 | ${policy}`,
  );
  return {
    planId,
    budget: chaseBudget(policy, baseAmount, totalPeriods, periodCfg.maxBetPerRound),
    firstStake,
  };
}

export async function stopChasePlan(planId: number, status: ChaseStatus = "stopped", reason = "用户手动停止") {
  await db
    .update(chasePlans)
    .set({ status, stopReason: reason, finishedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(chasePlans.id, planId), inArray(chasePlans.status, ["active", "paused"])));
}

export async function listChasePlans(userId: number, limit = 20) {
  return db
    .select()
    .from(chasePlans)
    .where(eq(chasePlans.userId, userId))
    .orderBy(desc(chasePlans.id))
    .limit(limit);
}

/** 由 RoundEngine 注入：实际落注函数（engine.placeBet），保持单写者 */
export type ChasePlacer = (input: {
  userId: number;
  roundId: number;
  side: ChaseSide;
  amount: number;
  idemKey?: string;
}) => Promise<{ betId: number; shadow?: boolean }>;

async function openRoundFor(period: PeriodKey) {
  const guard = new Date(Date.now() + CHASE_TAIL_GUARD_MS);
  const rows = await db
    .select()
    .from(rounds)
    .where(and(eq(rounds.periodType, period), eq(rounds.status, "betting"), gt(rounds.lockTime, guard)))
    .orderBy(desc(rounds.startTime))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * 反序列化式调度：每 tick 为每个 active 计划推进「当前这一期」。
 * 返回统计值，便于 SSE 日志与巡检。
 */
export async function runChaseScheduler(
  deps: { cfg: PlatformConfig; placeBet: ChasePlacer },
  period: PeriodKey,
): Promise<{ advanced: number; placed: number; failed: number }> {
  const plans = await db
    .select()
    .from(chasePlans)
    .where(and(eq(chasePlans.status, "active"), eq(chasePlans.periodType, period)))
    .orderBy(chasePlans.id)
    .limit(CHASE_BATCH);
  if (!plans.length) return { advanced: 0, placed: 0, failed: 0 };

  const round = await openRoundFor(period);
  if (!round) return { advanced: 0, placed: 0, failed: 0 };

  const periodCfg = PERIODS[period];
  let placed = 0;
  let failed = 0;

  for (const plan of plans) {
    if (plan.lastRoundId === round.id) continue;

    const seq = plan.executedPeriods + 1;
    if (seq > plan.totalPeriods) {
      await stopChasePlan(plan.id, "completed", "计划期数已执行完毕");
      continue;
    }

    const amount = chaseStakeAt(
      plan.multiplierPolicy as ChaseMultiplierPolicy,
      plan.baseAmount,
      seq,
      Math.min(periodCfg.maxBetPerRound, deps.cfg.maxBetPerRound),
    );

    // 先 claim 这一期：(plan_id, seq) 唯一索引是幂等的唯一真相
    const claimed = await db
      .insert(chasePlanItems)
      .values({ planId: plan.id, seq, roundId: round.id, amount, status: "pending" })
      .onConflictDoNothing({ target: [chasePlanItems.planId, chasePlanItems.seq] })
      .returning({ id: chasePlanItems.id });
    const itemId = claimed[0]?.id;
    if (!itemId) continue;

    // 余额预检：不足就把计划停掉，而不是让 placeBet 抛错后还在下一 tick 重试
    const wallet = await getAvailable(plan.userId);
    if (wallet.available < amount) {
      await db
        .update(chasePlanItems)
        .set({ status: "skipped", reason: `可用额度不足（可用 ${wallet.available} / 需 ${amount}）` })
        .where(eq(chasePlanItems.id, itemId));
      await stopChasePlan(plan.id, "failed", `第 ${seq} 期可用额度不足`);
      failed += 1;
      continue;
    }

    try {
      const bet = await deps.placeBet({
        userId: plan.userId,
        roundId: round.id,
        side: plan.side as ChaseSide,
        amount,
        idemKey: `chase:${plan.id}:${seq}`,
      });
      await db
        .update(chasePlanItems)
        .set({ status: "placed", betId: bet.betId, reason: bet.shadow ? "影子封禁：记录标记为不参与激励池" : null })
        .where(eq(chasePlanItems.id, itemId));
      const nextExecuted = seq;
      await db
        .update(chasePlans)
        .set({
          executedPeriods: nextExecuted,
          lastRoundId: round.id,
          updatedAt: new Date(),
          ...(nextExecuted >= plan.totalPeriods
            ? { status: "completed" as ChaseStatus, finishedAt: new Date(), stopReason: "计划期数已执行完毕" }
            : {}),
        })
        .where(eq(chasePlans.id, plan.id));
      placed += 1;
      await logTerminal(
        "info",
        "连续研判",
        `连续研判 #${plan.id} 第 ${seq}/${plan.totalPeriods} 期已落注 ${amount.toLocaleString("en-US")} 账户额度 | 周期 ${round.code}`,
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message : "未知错误";
      await db
        .update(chasePlanItems)
        .set({ status: "failed", reason: reason.slice(0, 200) })
        .where(eq(chasePlanItems.id, itemId));
      // 业务性失败（额度/限额/冷静期）直接停计划；其它异常也停，避免每 tick 刷错误日志
      const fatal = /额度不足|上限|冷静期|冻结|已锁定|窗口已关闭/.test(reason);
      await stopChasePlan(plan.id, fatal ? "failed" : "stopped", `第 ${seq} 期落注失败：${reason}`);
      failed += 1;
    }
  }

  return { advanced: plans.length, placed, failed };
}

/**
 * 结算后推进：命中即停（stop_on_win）。
 * 只读 bets.status，不参与赔付计算 —— 赔付永远由 settlement + Ledger 单独完成。
 */
export async function advanceChaseAfterSettlement(roundId: number): Promise<{ wonStop: number }> {
  const items = await db
    .select({
      itemId: chasePlanItems.id,
      planId: chasePlanItems.planId,
      betId: chasePlanItems.betId,
      betStatus: bets.status,
      stopOnWin: chasePlans.stopOnWin,
      planStatus: chasePlans.status,
    })
    .from(chasePlanItems)
    .innerJoin(chasePlans, eq(chasePlans.id, chasePlanItems.planId))
    .innerJoin(bets, eq(bets.id, chasePlanItems.betId))
    .where(and(eq(chasePlanItems.roundId, roundId), eq(chasePlanItems.status, "placed")));

  let wonStop = 0;
  for (const item of items) {
    if (item.planStatus !== "active") continue;
    if (!item.stopOnWin) continue;
    if (item.betStatus !== "won") continue;
    await stopChasePlan(item.planId, "won_stop", `连续研判 #${item.planId} 命中即停`);
    wonStop += 1;
  }
  return { wonStop };
}
