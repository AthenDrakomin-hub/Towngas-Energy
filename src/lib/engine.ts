import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  bets,
  resultOverrides,
  roundSettlements,
  rounds,
  sectorBets,
  signals as signalsTable,
  users,
  hostingProducts,
} from "@/db/schema";
import { BETTING_SEC, LOCK_BUFFER_SEC, PERIODS, PERIOD_KEYS, WINDOW_MS, type PeriodKey } from "./constants";
import { getConfig, type PlatformConfig } from "./config";
import { lastCarBefore, lastCarInWindow } from "./collector";
import { applyLedger, ensureAccount, postLedger } from "./ledger";
import { logTerminal, pruneLogs } from "./logs";
import { buildPayoutPlan, decideResult, type SettlementResult } from "./settlement";
import {
  isPlayType,
  buildPlayPlan,
  evaluateRound,
  getPlay,
  isValidPlayKey,
  limitsFor,
  winningKeyOf,
  PLAY_TYPES,
  type PlayType,
  type RoundOutcome,
} from "./plays";
import { applyHostingSeedProgress, matureHostingSubscriptions, settleHostingBids } from "./hosting";
import { MSG } from "./copy";
import { assertDailyBudget } from "./budget";
import { settleSectorRound } from "./sectors";
import { computeSignal, persistSignal } from "./signal";
import { roundCodeOf } from "./format";
import { checkAchievements } from "./gamification";
import { advanceChaseAfterSettlement } from "./chase";
import { settleRoundRebates } from "./agent";

export type RoundRow = typeof rounds.$inferSelect;

/** 按周期类型计算时间边界，结算时刻错开 */
export function windowBounds(period: PeriodKey = "5m", now = new Date()) {
  const cfg = PERIODS[period];
  const offsetMs = cfg.settleOffsetSec * 1000;
  const adjusted = new Date(now.getTime() - offsetMs);
  const index = Math.floor(adjusted.getTime() / cfg.windowMs);
  const start = new Date(index * cfg.windowMs + offsetMs);
  return { start, end: new Date(start.getTime() + cfg.windowMs) };
}

const lockState = globalThis as typeof globalThis & { __cnxTick?: Promise<void>; __cnxLastTick?: number };
const hostingState = globalThis as typeof globalThis & { __cnxLastHosting?: number };
/** 到期还本的巡检间隔：5 分钟一次足够，别让每 900ms 的心跳去扫持仓表 */
const HOSTING_SWEEP_MS = 300_000;

/** 引擎心跳：由 SSE 流与 API 请求驱动，内部限频，多周期并行 */
export async function tickEngine(forceTick = false): Promise<void> {
  const now = Date.now();
  if (lockState.__cnxLastTick && now - lockState.__cnxLastTick < 900 && !forceTick) return;
  if (lockState.__cnxTick) return lockState.__cnxTick;
  lockState.__cnxLastTick = now;
  lockState.__cnxTick = (async () => {
    try {
      const cfg = await getConfig();
      // 10 选 5 简化引擎：不再拉取外部行情、不再跑旧玩法做市/研判/追号，只推进当前轮次与开奖
      await closeRetiredPeriodRounds();
      await settleOverdueRounds(cfg);
      await advancePhases(cfg);
      for (const period of PERIOD_KEYS) {
        await ensureCurrentRound(cfg, period);
      }
      if (Math.random() < 0.05) await pruneLogs();
      // 托管到期还本：低频巡检，与快频引擎解耦（托管是月级产品，不需要秒级关心）
      if (!hostingState.__cnxLastHosting || now - hostingState.__cnxLastHosting > HOSTING_SWEEP_MS) {
        hostingState.__cnxLastHosting = now;
        try {
          // 节能托管：按创建时写好的每日进度计划注入种子认购，让已募金额每天向满员推进
          await applyHostingSeedProgress();
          await matureHostingSubscriptions();
          // 到期的额度竞价项目：自动清算（溢价优先分配）
          const dueBids = await db
            .select({ id: hostingProducts.id })
            .from(hostingProducts)
            .where(
              and(
                eq(hostingProducts.allocationMode, "auction"),
                isNotNull(hostingProducts.bidDeadline),
                lte(hostingProducts.bidDeadline, new Date()),
              ),
            )
            .limit(5);
          for (const row of dueBids) {
            await settleHostingBids(row.id);
          }
        } catch (err) {
          await logTerminal("error", "托管", `托管巡检异常 | ${err instanceof Error ? err.message : "未知"}`);
        }
      }
    } catch (err) {
      await logTerminal("error", "引擎", `周期引擎异常 | ${err instanceof Error ? err.message : "未知"}`);
    } finally {
      lockState.__cnxTick = undefined;
    }
  })();
  return lockState.__cnxTick;
}

export async function ensureRoundForWindow(start: Date, cfg: PlatformConfig, period: PeriodKey = "5m"): Promise<RoundRow> {
  const periodCfg = PERIODS[period];
  const code = `${period}-${roundCodeOf(start)}`;
  const existing = await db.select().from(rounds).where(eq(rounds.code, code)).limit(1);
  if (existing[0]) return existing[0];
  const lockTime = new Date(start.getTime() + periodCfg.bettingSec * 1000);
  const settleTime = new Date(start.getTime() + periodCfg.windowMs);
  const inserted = await db
    .insert(rounds)
    .values({
      code,
      periodType: period,
      startTime: start,
      lockTime,
      settleTime,
      status: "betting",
      rakeRate: cfg.rakeRate,
    })
    .onConflictDoNothing({ target: rounds.code })
    .returning();
  if (inserted[0]) {
    await logTerminal(
      "info",
      "推送",
      `新的研判周期 ${code} 已开放 | ${periodCfg.label} | 提交窗口 ${start.toISOString().slice(11, 16)}-${lockTime.toISOString().slice(11, 16)} UTC`,
    );
    return inserted[0];
  }
  const again = await db.select().from(rounds).where(eq(rounds.code, code)).limit(1);
  return again[0];
}

export async function advancePhases(cfg: PlatformConfig) {
  const due = await db
    .select()
    .from(rounds)
    .where(and(eq(rounds.status, "betting"), lte(rounds.lockTime, new Date())))
    .orderBy(asc(rounds.id))
    .limit(10);
  for (const round of due) {
    await db.update(rounds).set({ status: "locked" }).where(eq(rounds.id, round.id));
    await logTerminal(
      "info",
      "锁定",
      `周期 ${round.code} 已封盘 | 等待结果公布`,
    );
  }
}

/**
 * 关闭已下线周期的悬挂轮次
 *
 * 周期列表（PERIOD_KEYS）收窄以后，旧周期可能留着几条 status=betting/locked 的轮次，
 * 它们再也不会被推进，会一直挂在「进行中」。这里把它们一次性收口：
 *   - 已过锁盘时间 → 走正常结算（有出价就按竞标清算，没出价就空结算）
 *   - 还没到锁盘时间 → 置为 locked，下一轮巡检自然结算
 */
export async function closeRetiredPeriodRounds(): Promise<number> {
  const active = PERIOD_KEYS as string[];
  const stale = await db
    .select({ id: rounds.id, lockTime: rounds.lockTime })
    .from(rounds)
    .where(and(inArray(rounds.status, ["betting", "locked"]), notInArray(rounds.periodType, active)))
    .limit(20);

  let closed = 0;
  for (const row of stale) {
    if (Date.now() < row.lockTime.getTime()) {
      await db.update(rounds).set({ status: "locked" }).where(eq(rounds.id, row.id));
      continue;
    }
    try {
      const cfg = await getConfig();
      const fresh = await db.select().from(rounds).where(eq(rounds.id, row.id)).limit(1);
      if (!fresh.length) continue;
      await settleRound(fresh[0], cfg, false);
      closed += 1;
    } catch (err) {
      await logTerminal("error", "结算", `关闭旧周期轮次 #${row.id} 失败 | ${err instanceof Error ? err.message : "未知"}`);
    }
  }
  if (stale.length) {
    await logTerminal("info", "结算", `旧周期轮次收口：处理 ${stale.length} 条，结算 ${closed} 条`);
  }
  return closed;
}

export async function settleOverdueRounds(cfg: PlatformConfig) {
  const due = await db
    .select()
    .from(rounds)
    .where(and(inArray(rounds.status, ["betting", "locked"]), lte(rounds.settleTime, new Date())))
    .orderBy(asc(rounds.id))
    .limit(6);
  for (const round of due) {
    await settleRound(round, cfg, false);
  }
}

export async function ensureCurrentRound(cfg: PlatformConfig, period: PeriodKey = "5m") {
  const { start } = windowBounds(period);
  await ensureRoundForWindow(start, cfg, period);
}

async function platformUserId(): Promise<number> {
  const rows: { id: number }[] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, "__platform__"))
    .limit(1);
  if (rows.length > 0) return rows[0].id;
  const created: { id: number }[] = await db
    .insert(users)
    .values({
      username: "__platform__",
      passwordHash: "system",
      nickname: "平台流动性账户",
      role: "system",
    })
    .onConflictDoNothing({ target: users.username })
    .returning({ id: users.id });
  if (created.length > 0) {
    await ensureAccount(created[0].id);
    return created[0].id;
  }
  const again: { id: number }[] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, "__platform__"))
    .limit(1);
  return again[0].id;
}

export async function takeOverride(round: RoundRow): Promise<"up" | "down" | "draw" | null> {
  const rows = await db
    .select()
    .from(resultOverrides)
    .where(and(isNull(resultOverrides.consumedAt), or(eq(resultOverrides.roundId, round.id), eq(resultOverrides.roundCode, round.code))))
    .orderBy(desc(resultOverrides.id))
    .limit(1);
  let row = rows[0];
  if (!row) {
    const generic = await db
      .select()
      .from(resultOverrides)
      .where(and(isNull(resultOverrides.consumedAt), isNull(resultOverrides.roundId), isNull(resultOverrides.roundCode)))
      .orderBy(desc(resultOverrides.id))
      .limit(1);
    row = generic[0];
  }
  if (!row) return null;
  await db.update(resultOverrides).set({ consumedAt: new Date(), appliedAt: new Date() }).where(eq(resultOverrides.id, row.id));
  return row.direction as "up" | "down" | "draw";
}

/** 管理员指定结果只改方向（涨跌/组合），不改单双、大小、定位这些客观数字口径 */
export function enforceOverride(outcome: RoundOutcome, override: "up" | "down" | "draw" | null): RoundOutcome {
  if (!override) return outcome;
  if (override === "draw") return { ...outcome, trend: "flat", joint: null };
  return { ...outcome, trend: override, joint: `${override}_${outcome.band}`, complete: true };
}

/**
 * 清算：多玩法矩阵 + 规则引擎（legacy）+ 赔付计算 + 账本写入
 *
 * 三种结算并存，互不污染：
 *   1) legacy  —— 迁移前的历史记录（play_type='legacy'），按旧规则结清，只为不让老记录悬空
 *   2) pari    —— trend（指数走向），按贡献分配，抽 5% 平台运营费
 *   3) fixed   —— band / volatility / point / joint，固定激励倍数，受异常熔断约束
 *   4) 已下线维度（parity/size/digit/combo 等）—— 份额原路退回
 *
 * 幂等：每条流水带 settle:{roundId}:{playType}:{kind}:{betId}；注单状态更新带 status='open' 守卫。
 */
export async function settleRound(
  round: RoundRow,
  cfg: PlatformConfig,
  allowReplay: boolean,
): Promise<{ result: SettlementResult; source: string; note: string }> {
  if (round.status === "settled" || round.status === "cancelled") {
    return { result: (round.result ?? "draw") as SettlementResult, source: round.resultSource ?? "rule_a", note: "已结算" };
  }

  // 当前主线：5 分钟一期的 10 选 5 板块竞标。
  // 开奖只认「后台预设的 5 个板块」或「随机抽 5 个」，不再依赖采集指数、旧玩法清算、追号或返佣。
  if (round.periodType === "5m") {
    const hadPreset = Array.isArray(round.sectorWinners) && round.sectorWinners.length >= 1;
    const draw = await settleSectorRound(round.id);
    const source = hadPreset ? "admin_preset" : "sector_random";
    const [participantsRow] = await db
      .select({ n: sql<number>`count(distinct ${sectorBets.userId})::int` })
      .from(sectorBets)
      .where(eq(sectorBets.roundId, round.id));
    await db
      .update(rounds)
      .set({
        status: "settled",
        result: "draw",
        resultSource: source,
        rakeAmount: 0,
        participants: Number(participantsRow?.n ?? 0),
      })
      .where(eq(rounds.id, round.id));
    await logTerminal(
      "info",
      "结算",
      `周期 ${round.code} 10选5 结果公布（${hadPreset ? "预设" : "随机"}） | 唯一中标 ${draw.leader ? draw.leader : "-"} | 中标单 ${draw.won} / 未中标单 ${draw.lost} | 激励 ${draw.payout.toLocaleString("en-US")}`,
    );
    return { result: "draw", source, note: "10选5 已公布结果" };
  }

  const windowStart = round.startTime;
  const windowEnd = round.settleTime;
  const snap = await lastCarInWindow(windowStart, windowEnd);
  const liveSnap = snap && snap.source !== "replay" ? snap : null;
  const effectiveSnap = liveSnap ?? (allowReplay ? snap : null);

  // 涨跌口径的基准：同周期上一期已结算轮次的结算指数；缺失则退到窗口开始前最近一条行情
  const prevRound = await db
    .select({ car: rounds.settleCar })
    .from(rounds)
    .where(and(eq(rounds.periodType, round.periodType), lt(rounds.startTime, round.startTime), eq(rounds.status, "settled")))
    .orderBy(desc(rounds.startTime))
    .limit(1);
  const prevCar = prevRound[0]?.car ?? (await lastCarBefore(windowStart))?.car ?? null;

  const override = await takeOverride(round);
  const rawOutcome = evaluateRound(effectiveSnap?.car ?? null, prevCar);
  const outcome = rawOutcome ? enforceOverride(rawOutcome, override) : null;
  const playResults = outcome
    ? {
        ...outcome,
        winners: Object.fromEntries(PLAY_TYPES.map((t) => [t, winningKeyOf(t, outcome)])),
      }
    : null;

  const roundBets = await db.select().from(bets).where(eq(bets.roundId, round.id));
  const legacyBets = roundBets.filter((b) => (b.playType ?? "legacy") === "legacy");
  const pid = await platformUserId();
  let rakeTotal = 0;

  // ---- 1) legacy 注单：老规则，不能让迁移前的注单悬空 ----
  let legacyNote = "";
  if (legacyBets.length) {
    const signalRow = await db
      .select()
      .from((await import("@/db/schema")).signals)
      .where(eq((await import("@/db/schema")).signals.roundId, round.id))
      .limit(1);
    const aiDirection = signalRow[0]?.direction === "up" || signalRow[0]?.direction === "down" ? signalRow[0].direction : "flat";
    const decision = decideResult({
      car: effectiveSnap?.car ?? null,
      roundCode: round.code,
      aiDirection,
      cfg,
      override,
    });
    legacyNote = decision.note;
    const plan = buildPayoutPlan({
      result: decision.result,
      rakeRate: round.rakeRate ?? cfg.rakeRate,
      bets: legacyBets.map((b) => ({ id: b.id, userId: b.userId, side: b.side, amount: b.amount, isFake: b.isFake })),
    });
    rakeTotal += plan.rakeAmount;

    for (const refund of plan.refunds) {
      if (refund.amount <= 0) continue;
      await postLedger({
        userId: refund.userId,
        amount: refund.amount,
        type: "refund",
        refId: `round:${round.id}`,
        idemKey: `settle:${round.id}:refund:${refund.betId}`,
        remark: `周期 ${round.code} 本期无效，份额退回`,
      });
      await db
        .update(bets)
        .set({ status: "refunded", payout: refund.amount })
        .where(and(eq(bets.id, refund.betId), eq(bets.status, "open")));
    }
    for (const upd of plan.updates) {
      if (upd.payout > 0) {
        await postLedger({
          userId: upd.userId,
          amount: upd.payout,
          type: "payout",
          refId: `round:${round.id}`,
          idemKey: `settle:${round.id}:payout:${upd.betId}`,
          remark: `周期 ${round.code} 清算收益（结算率 ${plan.ratio.toFixed(2)}x）`,
        });
      }
      await db
        .update(bets)
        .set({ status: upd.status, payout: upd.payout })
        .where(and(eq(bets.id, upd.betId), eq(bets.status, "open")));
    }
    for (const ab of plan.absorbed) {
      await db
        .update(bets)
        .set({ status: "absorbed", payout: 0 })
        .where(and(eq(bets.id, ab.betId), eq(bets.status, "open")));
    }
    if (plan.rakeAmount > 0) {
      await postLedger({
        userId: pid,
        amount: plan.rakeAmount,
        type: "rake",
        refId: `round:${round.id}`,
        idemKey: `settle:${round.id}:rake`,
        remark: `周期 ${round.code} 生态服务费回收（legacy）`,
      });
    }
  }

  // ---- 1.5) 板块竞标（10 选 5）：开奖并结算 ----
  try {
    const draw = await settleSectorRound(round.id);
    if (draw.winners.length) {
      await logTerminal(
        "info",
        "板块竞标",
        `周期 ${round.code} 结果公布 | 唯一中标 ${draw.leader ?? "-"} | 中标单 ${draw.won} / 未中标单 ${draw.lost} | 激励 ${draw.payout.toLocaleString("en-US")} | 公布耗时 ${draw.drawMs}ms`,
      );
    }
  } catch (err) {
    await logTerminal("error", "板块竞标", `结算异常 | ${err instanceof Error ? err.message : "未知"}`);
  }

  // ---- 2) 竞标模式（需求响应竞价）已于 2026-12-14 下线，src/lib/auction.ts 已删除。
  //      存量 playType='auction' 的注单不再产生新记录，结算时走下方「已下线玩法」分支原路退回份额。 ----

  // ---- 3) 历史玩法：按玩法独立结算，互不共享池子 ----
  const aliveBets = roundBets.filter((b) => (b.playType ?? "legacy") !== "legacy" && b.status === "open");
  const byType = new Map<PlayType, typeof aliveBets>();
  for (const bet of aliveBets) {
    const type = bet.playType as PlayType;
    const list = byType.get(type) ?? [];
    list.push(bet);
    byType.set(type, list);
  }

  for (const [type, list] of byType) {
    // 已下线的历史维度（parity / size / digit / combo 等）：份额原路退回，不留悬空记录
    if (!isPlayType(type)) {
      for (const bet of list) {
        await postLedger({
          userId: bet.userId,
          amount: bet.amount,
          type: "refund",
          refId: `round:${round.id}`,
          idemKey: `settle:${round.id}:${type}:retired:${bet.id}`,
          remark: `周期 ${round.code} 该研判维度已下线，份额退回`,
        });
        await db
          .update(bets)
          .set({ status: "refunded", payout: bet.amount })
          .where(and(eq(bets.id, bet.id), eq(bets.status, "open")));
      }
      continue;
    }

    // 数据缺口：无法判定，全线原路退还
    if (!outcome) {
      for (const bet of list) {
        await postLedger({
          userId: bet.userId,
          amount: bet.amount,
          type: "refund",
          refId: `round:${round.id}`,
          idemKey: `settle:${round.id}:${type}:refund:${bet.id}`,
          remark: `周期 ${round.code} 数据缺口，份额退回（${type}）`,
        });
        await db
          .update(bets)
          .set({ status: "refunded", payout: bet.amount })
          .where(and(eq(bets.id, bet.id), eq(bets.status, "open")));
      }
      continue;
    }

    const plan = buildPlayPlan({
      type,
      outcome,
      bets: list.map((b) => ({
        id: b.id,
        userId: b.userId,
        amount: b.amount,
        playKey: b.playKey ?? b.side,
        isFake: b.isFake,
      })),
    });

    for (const refund of plan.refunds) {
      if (refund.amount <= 0) continue;
      await postLedger({
        userId: refund.userId,
        amount: refund.amount,
        type: "refund",
        refId: `round:${round.id}`,
        idemKey: `settle:${round.id}:${type}:refund:${refund.betId}`,
        remark: `周期 ${round.code} ${getPlay(type).label} 平局退还`,
      });
      await db
        .update(bets)
        .set({ status: "refunded", payout: refund.amount })
        .where(and(eq(bets.id, refund.betId), eq(bets.status, "open")));
    }
    for (const upd of plan.updates) {
      if (upd.payout > 0) {
        await postLedger({
          userId: upd.userId,
          amount: upd.payout,
          type: "payout",
          refId: `round:${round.id}`,
          idemKey: `settle:${round.id}:${type}:payout:${upd.betId}`,
          remark: `周期 ${round.code} ${getPlay(type).label} 命中（激励倍数 ${getPlay(type).odds}）`,
        });
      }
      await db
        .update(bets)
        .set({ status: upd.status, payout: upd.payout })
        .where(and(eq(bets.id, upd.betId), eq(bets.status, "open")));
    }
    for (const ab of plan.absorbed) {
      await db
        .update(bets)
        .set({ status: "absorbed", payout: 0 })
        .where(and(eq(bets.id, ab.betId), eq(bets.status, "open")));
    }
    if (plan.platformNet > 0) {
      rakeTotal += plan.platformNet;
      await postLedger({
        userId: pid,
        amount: plan.platformNet,
        type: "rake",
        refId: `round:${round.id}`,
        idemKey: `settle:${round.id}:rake:${type}`,
        remark: `周期 ${round.code} ${getPlay(type).label} 平台净额${plan.capped ? "（敞口封顶）" : ""}`,
      });
    }
  }

  const participants = new Set(roundBets.filter((b) => !b.isFake).map((b) => b.userId)).size;
  const displayResult: SettlementResult = outcome
    ? outcome.trend === "flat"
      ? "draw"
      : outcome.trend
    : "draw";
  const resultSource = !outcome
    ? "collector_gap"
    : override
      ? "admin_override"
      : effectiveSnap?.source === "replay"
        ? "archive_replay"
        : "play_matrix";

  await db
    .update(rounds)
    .set({
      status: "settled",
      result: displayResult,
      resultSource,
      rakeAmount: rakeTotal,
      settleCar: effectiveSnap?.car ?? null,
      playResults: playResults ?? undefined,
      participants,
    })
    .where(eq(rounds.id, round.id));

  await db.insert(roundSettlements).values({
    roundId: round.id,
    windowStart,
    windowEnd,
    settlementCar: effectiveSnap?.car ?? null,
    settlementOnlinetime: effectiveSnap?.onlinetime ?? null,
    settlementOnlineCount: effectiveSnap?.onlineCount ?? null,
    result: displayResult,
    resultSource,
  });

  await logTerminal(
    "info",
    "对齐",
    `周期 ${round.code} 对齐 | 窗口=${windowStart.toISOString().slice(11, 16)}-${windowEnd.toISOString().slice(11, 16)} | 指数 ${outcome?.prevPoint ?? "-"}→${outcome?.point ?? "-"}`,
  );
  await logTerminal(
    displayResult === "draw" ? "warn" : "info",
    "清算",
    `周期 ${round.code} 结算 | ${outcome ? `走向=${outcome.trend} 区间=${outcome.band} 波动=${outcome.volatility ?? "-"} 点位=${outcome.point}` : "数据缺口"} | 平台运营费=${rakeTotal.toLocaleString("en-US")}${legacyNote ? ` | 历史: ${legacyNote}` : ""}`,
  );
  await logTerminal(
    "info",
    "推送",
    `结算事件已推送 | 下一周期窗口 ${windowEnd.toISOString().slice(11, 16)}-${new Date(windowEnd.getTime() + WINDOW_MS).toISOString().slice(11, 16)}`,
  );

  await checkAchievements(roundBets.filter((b) => !b.isFake).map((b) => b.userId));

  // 结算后的两条旁路：都不改赔付结果，失败只记日志，不回滚已落定账务
  try {
    await settleRoundRebates(round.id);
  } catch (err) {
    await logTerminal("error", "合作激励", `周期 ${round.code} 合作机构激励结算异常 | ${err instanceof Error ? err.message : "未知"}`);
  }
  try {
    await advanceChaseAfterSettlement(round.id);
  } catch (err) {
    await logTerminal("error", "连续研判", `周期 ${round.code} 连续研判推进异常 | ${err instanceof Error ? err.message : "未知"}`);
  }

  return {
    result: displayResult,
    source: resultSource,
    note: outcome ? `走向=${outcome.trend} 区间=${outcome.band} 波动=${outcome.volatility ?? "-"} 点位=${outcome.point}` : "数据缺口",
  };
}

/** 流动性维护：根据池子不平衡度自动在弱势方补充流动性，按周期类型隔离 */
export async function marketMake(cfg: PlatformConfig, period: PeriodKey = "5m") {
  if (!cfg.marketMaking) return;
  const periodCfg = PERIODS[period];
  const { start } = windowBounds(period);
  const round = await db.select().from(rounds).where(and(eq(rounds.startTime, start), eq(rounds.periodType, period))).limit(1);
  const current = round[0];
  if (!current || current.status !== "betting") return;

  const botRows = await db.select().from(users).where(eq(users.role, "bot")).limit(40);
  if (!botRows.length) return;

  // 基于池子不平衡度决定流动性维护方向和金额：弱势方补充流动性
  const total = current.totalPool || 1;
  const imbalance = (current.upPool - current.downPool) / total;
  const targetSide = imbalance > 0.05 ? "down" : imbalance < -0.05 ? "up" : null;
  if (!targetSide) return;

  // 按周期类型调整做市强度
  const intensity = period === "1m" ? 0.5 : period === "30m" ? 2 : 1;
  const botCount = Math.min(2, Math.floor(Math.abs(imbalance) * 10 * intensity) + 1);
  const baseAmount = Math.round(periodCfg.minBet * (1 + Math.abs(imbalance) * 3));
  let stake = 0;

  for (let i = 0; i < botCount; i += 1) {
    const bot = botRows[i % botRows.length];
    const amount = Math.min(baseAmount, periodCfg.maxBetPerRound);
    await db.insert(bets).values({
      roundId: current.id,
      userId: bot.id,
      side: targetSide,
      playType: "trend",
      playKey: targetSide,
      oddsMode: "pari",
      odds: getPlay("trend").odds,
      amount,
      isFake: true,
    });
    stake += amount;
  }

  if (stake > 0) {
    await db
      .update(rounds)
      .set(
        targetSide === "up"
          ? { upPool: sql`${rounds.upPool} + ${stake}`, totalPool: sql`${rounds.totalPool} + ${stake}` }
          : { downPool: sql`${rounds.downPool} + ${stake}`, totalPool: sql`${rounds.totalPool} + ${stake}` },
      )
      .where(eq(rounds.id, current.id));
  }
}

export async function refreshSignal(cfg: PlatformConfig, period: PeriodKey = "5m") {
  const { start } = windowBounds(period);
  const round = await db.select().from(rounds).where(and(eq(rounds.startTime, start), eq(rounds.periodType, period))).limit(1);
  const current = round[0];
  if (!current) return;
  const existing = await db.select().from(signalsTable).where(eq(signalsTable.roundId, current.id)).limit(1);
  const bias = current.totalPool > 0 ? (current.upPool - current.downPool) / current.totalPool : 0;
  const snapshot = await computeSignal({ id: current.id, code: current.code }, bias);
  if (existing.length && Math.random() > 0.12) return;
  await persistSignal(snapshot);
}

export type BetInput = { userId: number; roundId: number; side: "up" | "down"; amount: number; idemKey?: string };

/** 统一落注入参：快频层所有玩法都从这里进（legacy 只用于读历史，不再新开） */
export type PlayBetInput = {
  userId: number;
  roundId: number;
  playType: PlayType;
  playKey: string;
  amount: number;
  idemKey?: string;
};

/**
 * 唯一落注入口（多玩法）。
 *
 * 单写者：bets / accounts / rounds 池子只在这里被写。追号、API、做市都必须回调这里，
 * 否则日限额、冷静期、影子封禁、池子累计就会有两套实现，两套必然不同步。
 */
export async function placePlay(input: PlayBetInput) {
  const cfg = await getConfig();
  const type = input.playType;
  const def = getPlay(type);
  if (!isValidPlayKey(type, input.playKey)) throw new Error(`${def.label} 选项无效：${input.playKey}`);

  const roundRows = await db.select().from(rounds).where(eq(rounds.id, input.roundId)).limit(1);
  const round = roundRows[0];
  if (!round) throw new Error("周期不存在");
  if (round.status !== "betting") throw new Error(MSG.roundLocked);
  if (Date.now() >= round.lockTime.getTime()) throw new Error(MSG.windowClosed);

  const userRows = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
  const user = userRows[0];
  if (!user) throw new Error("节点不存在");
  if (user.status === "banned") throw new Error(MSG.banned);
  if (user.status === "cooldown") throw new Error("冷静期生效中，请稍后再试");
  if (user.role === "bot") throw new Error(MSG.botForbidden);

  const period = round.periodType as PeriodKey;
  const periodCfg = PERIODS[period] ?? PERIODS["5m"];
  const lim = limitsFor(type, period, periodCfg.minBet, periodCfg.maxBetPerRound);
  const minBet = Math.max(lim.min, cfg.minBet);
  const maxBet = Math.min(lim.max, cfg.maxBetPerRound);

  const amount = Math.floor(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error(MSG.amountInvalid);
  if (amount < minBet) throw new Error(MSG.belowMin(minBet));
  if (amount > maxBet) throw new Error(MSG.aboveMax(maxBet));

  // 日限额跨产品累计：快频（bets）+ 托管认购都在每日风险预算内（budget.ts 是唯一来源）
  await assertDailyBudget(input.userId, amount, cfg.maxDailyStake);

  const balance = await db
    .select({ balance: accounts.balance })
    .from(accounts)
    .where(eq(accounts.userId, input.userId))
    .limit(1);
  if ((balance[0]?.balance ?? 0) < amount) throw new Error(MSG.insufficient);

  const shadow = user.status === "shadow_banned";
  const idemKey = input.idemKey ?? `bet:${round.id}:${input.userId}:${type}:${input.playKey}:${Date.now()}`;
  const ledger = await postLedger({
    userId: input.userId,
    amount: -amount,
    type: "bet",
    refId: `round:${round.id}`,
    idemKey,
    remark: `周期 ${round.code} ${def.label}·${def.options.find((o) => o.key === input.playKey)?.label ?? input.playKey}`,
  });
  if (!ledger.applied) {
    // 幂等命中：这笔注单已经落过，直接回读，不再插入第二条
    const existing = await db.select({ id: bets.id }).from(bets).where(eq(bets.idemKey, idemKey)).limit(1);
    return { betId: existing[0]?.id ?? 0, shadow, idempotent: true, playType: type, playKey: input.playKey, odds: def.odds };
  }

  const inserted = await db
    .insert(bets)
    .values({
      roundId: round.id,
      userId: input.userId,
      side: input.playKey,
      playType: type,
      playKey: input.playKey,
      oddsMode: def.mode,
      odds: def.odds,
      idemKey,
      amount,
      isFake: shadow,
    })
    .returning({ id: bets.id });

  // 池子只统计 pari 玩法（涨跌），固定赔率玩法由平台做庄，不进池子
  if (!shadow && def.mode === "pari") {
    await db
      .update(rounds)
      .set(
        input.playKey === "up"
          ? { upPool: sql`${rounds.upPool} + ${amount}`, totalPool: sql`${rounds.totalPool} + ${amount}` }
          : { downPool: sql`${rounds.downPool} + ${amount}`, totalPool: sql`${rounds.totalPool} + ${amount}` },
      )
      .where(eq(rounds.id, round.id));
    await logTerminal(
      "info",
      "研判",
      `账号 #${user.id} 提交${def.label} · ${def.options.find((o) => o.key === input.playKey)?.label ?? input.playKey} ${amount.toLocaleString("en-US")} 碳积分 | 周期 ${round.code}`,
    );
  }

  return { betId: inserted[0]?.id ?? 0, shadow, idempotent: false, playType: type, playKey: input.playKey, odds: def.odds };
}

/** 兼容旧调用点（连续研判 / v1 接口）：等价于 trend 维度的上行/下行 */
export async function placeBet(input: BetInput) {
  const res = await placePlay({
    userId: input.userId,
    roundId: input.roundId,
    playType: "trend",
    playKey: input.side,
    amount: input.amount,
    idemKey: input.idemKey,
  });
  return { betId: res.betId, shadow: res.shadow };
}

export async function roundSnapshot(roundId: number, userId?: number) {
  const rows = await db.select().from(rounds).where(eq(rounds.id, roundId)).limit(1);
  const round = rows[0];
  if (!round) return null;
  const cfg = await getConfig();
  const now = Date.now();
  const phase =
    round.status === "settled"
      ? "settled"
      : round.status === "cancelled"
        ? "cancelled"
        : now < round.lockTime.getTime()
          ? "betting"
          : "settling";
  const upPool = round.upPool;
  const downPool = round.downPool;
  const totalPool = upPool + downPool;
  const payoutUp = upPool > 0 ? (totalPool * (1 - round.rakeRate)) / upPool : 0;
  const payoutDown = downPool > 0 ? (totalPool * (1 - round.rakeRate)) / downPool : 0;
  let myBets: {
    id: number;
    side: string;
    playType: string;
    playKey: string | null;
    amount: number;
    payout: number;
    status: string;
  }[] = [];
  if (userId) {
    myBets = await db
      .select({
        id: bets.id,
        side: bets.side,
        playType: bets.playType,
        playKey: bets.playKey,
        amount: bets.amount,
        payout: bets.payout,
        status: bets.status,
      })
      .from(bets)
      .where(and(eq(bets.roundId, roundId), eq(bets.userId, userId)));
  }
  return {
    id: round.id,
    code: round.code,
    periodType: round.periodType,
    assetSymbol: round.assetSymbol,
    startTime: round.startTime,
    lockTime: round.lockTime,
    settleTime: round.settleTime,
    status: round.status,
    phase,
    secondsToLock: Math.max(0, Math.floor((round.lockTime.getTime() - now) / 1000)),
    secondsToSettle: Math.max(0, Math.floor((round.settleTime.getTime() - now) / 1000)),
    upPool,
    downPool,
    totalPool,
    rakeRate: round.rakeRate,
    rakeAmount: Math.round(totalPool * round.rakeRate),
    payoutUp,
    payoutDown,
    upShare: totalPool > 0 ? upPool / totalPool : 0,
    downShare: totalPool > 0 ? downPool / totalPool : 0,
    participants: round.participants,
    result: round.result,
    resultSource: round.resultSource,
    settleCar: round.settleCar,
    // DR 竞标模式字段：模型已下线（2026-12-14），仅保留 schema 列读取，新轮次不再产生非零值
    demandKw: round.demandKw,
    bidKw: Number(round.bidKw),
    clearingPrice: round.clearingPrice,
    awardedKw: Number(round.awardedKw),
    actualCutKw: Number(round.actualCutKw),
    performanceBp: round.performanceBp,
    /** 本期各玩法口径（结算后才有值） */
    playResults: round.playResults ?? null,
    /** 玩法目录：前端按此渲染玩法 tab 与赔率，不在客户端硬编码 */
    plays: PLAY_TYPES.map((t) => {
      const def = getPlay(t);
      return {
        type: def.type,
        label: def.label,
        short: def.short,
        mode: def.mode,
        odds: def.odds,
        minBet: Math.max(cfg.minBet, def.minBet),
        maxBet: Math.min(cfg.maxBetPerRound, def.maxBet),
        options: def.options,
        description: def.description,
      };
    }),
    minBet: cfg.minBet,
    maxBetPerRound: cfg.maxBetPerRound,
    myBets,
    serverTime: new Date().toISOString(),
  };
}

export async function currentRoundSnapshot(userId?: number, period: PeriodKey = "5m") {
  const { start } = windowBounds(period);
  const rows = await db.select().from(rounds).where(and(eq(rounds.startTime, start), eq(rounds.periodType, period))).limit(1);
  let round = rows[0];
  if (!round) {
    const cfg = await getConfig();
    round = await ensureRoundForWindow(start, cfg, period);
  }
  return roundSnapshot(round.id, userId);
}

export async function roundsHistory(limit = 60, offset = 0, period?: PeriodKey) {
  const conditions = [lt(rounds.startTime, new Date())];
  if (period) conditions.push(eq(rounds.periodType, period));
  return db
    .select({
      id: rounds.id,
      code: rounds.code,
      periodType: rounds.periodType,
      startTime: rounds.startTime,
      settleTime: rounds.settleTime,
      status: rounds.status,
      totalPool: rounds.totalPool,
      upPool: rounds.upPool,
      downPool: rounds.downPool,
      result: rounds.result,
      resultSource: rounds.resultSource,
      settleCar: rounds.settleCar,
      rakeAmount: rounds.rakeAmount,
      participants: rounds.participants,
    })
    .from(rounds)
    .where(and(...conditions))
    .orderBy(desc(rounds.startTime))
    .limit(limit)
    .offset(offset);
}
