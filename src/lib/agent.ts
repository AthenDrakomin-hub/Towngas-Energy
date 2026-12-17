import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { agentProfiles, agentRebates, bets, rounds, users } from "@/db/schema";
import { postLedger } from "./ledger";
import { logTerminal } from "./logs";

/**
 * 合作机构激励（Agent Rebate）——Ledger 的「收益分配」扩展，不是独立账本。
 *
 * 三条硬约束：
 *   1. 激励只从当期平台运营费里再分配，不向用户额外计提；
 *   2. 激励金额计算与入账分离：先算计划（纯函数），再经 postLedger 带幂等键入账；
 *   3. 只认直接合作机构（users.referred_by → agent_profiles），不递归、不跨级。
 *      二级分佣留表结构（level / parent_user_id），P1 再开，避免一上线就出现多层抽水。
 */

/** 读取某用户的直接上级（合作机构）ID；`referred_by` 列无法经 Drizzle 映射，走原生 SQL */
async function getReferrerOf(userId: number): Promise<number | null> {
  const r = await db.execute(
    sql<{ ref: number | null }>`select "referred_by" as ref from users where id = ${userId} limit 1`,
  );
  return (r.rows?.[0]?.ref as number | null) ?? null;
}

/** 绑定某用户的直接上级（合作机构） */
async function setReferrerOf(userId: number, agentUserId: number): Promise<void> {
  await db.execute(sql`update users set "referred_by" = ${agentUserId} where id = ${userId}`);
}

/** 万分位：30 = 0.30% */
export const DEFAULT_REBATE_RATE_BP = 30;
export const MAX_REBATE_RATE_BP = 500;

export function rebateAmountOf(baseAmount: number, rateBp: number): number {
  if (baseAmount <= 0 || rateBp <= 0) return 0;
  return Math.floor((Math.floor(baseAmount) * Math.min(rateBp, MAX_REBATE_RATE_BP)) / 10000);
}

export async function ensureAgentProfile(
  userId: number,
  opts: { tier?: string; rateBp?: number; parentUserId?: number | null } = {},
) {
  const existing = await db.select().from(agentProfiles).where(eq(agentProfiles.userId, userId)).limit(1);
  if (existing[0]) return existing[0];
  const rateBp = Math.min(Math.max(opts.rateBp ?? DEFAULT_REBATE_RATE_BP, 0), MAX_REBATE_RATE_BP);
  const code = `AG${String(userId).padStart(6, "0")}`;
  const inserted = await db
    .insert(agentProfiles)
    .values({ userId, agentCode: code, tier: opts.tier ?? "bronze", rebateRateBp: rateBp, parentUserId: opts.parentUserId ?? null })
    .onConflictDoNothing({ target: agentProfiles.userId })
    .returning();
  if (inserted[0]) return inserted[0];
  const again = await db.select().from(agentProfiles).where(eq(agentProfiles.userId, userId)).limit(1);
  return again[0];
}

/** 绑定合作关系：只能绑一个上级，不能绑自己，上级必须有合作机构档案 */
export async function bindReferrer(userId: number, agentUserId: number) {
  if (userId === agentUserId) throw new Error("不能绑定自己为合作机构");
  const agent = await db
    .select()
    .from(agentProfiles)
    .where(and(eq(agentProfiles.userId, agentUserId), eq(agentProfiles.status, "active")))
    .limit(1);
  if (!agent[0]) throw new Error("目标节点不是有效合作机构");
  const ref = await getReferrerOf(userId);
  if (ref && ref !== agentUserId) throw new Error("合作关系已绑定，不可更改");
  await setReferrerOf(userId, agentUserId);
  return { userId, agentUserId };
}

/**
 * 周期激励结算：在 settleRound 完成（bets.status 已落定）之后调用。
 * 幂等键 rebate:{roundId}:{betId} —— 同一笔参与记录无论重算多少次只计一次。
 */
export async function settleRoundRebates(
  roundId: number,
  opts: { dryRun?: boolean } = {},
): Promise<{ planned: number; paid: number; budget: number; scaled: boolean }> {
  const roundRows = await db
    .select({ id: rounds.id, code: rounds.code, rakeAmount: rounds.rakeAmount })
    .from(rounds)
    .where(eq(rounds.id, roundId))
    .limit(1);
  const round = roundRows[0];
  if (!round) return { planned: 0, paid: 0, budget: 0, scaled: false };

  const rows = await db
    .select({
      betId: bets.id,
      betUserId: bets.userId,
      betAmount: bets.amount,
      agentUserId: sql<number>`users."referred_by"`,
      rateBp: agentProfiles.rebateRateBp,
      agentStatus: agentProfiles.status,
    })
    .from(bets)
    .innerJoin(users, eq(users.id, bets.userId))
    .innerJoin(agentProfiles, sql`${agentProfiles.userId} = users."referred_by"`)
    .where(and(eq(bets.roundId, roundId), eq(bets.isFake, false), sql`users."referred_by" is not null`));

  const candidates = rows
    .filter((r) => r.agentUserId && r.agentStatus === "active" && r.agentUserId !== r.betUserId)
    .map((r) => ({
      ...r,
      agentUserId: r.agentUserId as number,
      amount: rebateAmountOf(r.betAmount, r.rateBp),
    }))
    .filter((r) => r.amount > 0);

  const planned = candidates.reduce((a, r) => a + r.amount, 0);
  const budget = Math.max(0, round.rakeAmount ?? 0);
  const scale = planned > budget && planned > 0 ? budget / planned : 1;
  const scaled = scale < 1;

  let paid = 0;
  for (const c of candidates) {
    const amount = Math.floor(c.amount * scale);
    if (amount <= 0) continue;
    const idemKey = `rebate:${roundId}:${c.betId}`;
    if (!opts.dryRun) {
      // 先钱后账：postLedger 幂等，重复投递只会 applied=false
      await postLedger({
        userId: c.agentUserId,
        amount,
        type: "rebate",
        refId: `round:${roundId}`,
        idemKey,
        remark: `周期 ${round.code} 合作机构激励累计（${(c.rateBp / 100).toFixed(2)}%）`,
      });
      await db
        .insert(agentRebates)
        .values({
          agentUserId: c.agentUserId,
          fromUserId: c.betUserId,
          roundId,
          betId: c.betId,
          baseAmount: c.betAmount,
          rateBp: c.rateBp,
          amount,
          level: 1,
          idemKey,
        })
        .onConflictDoNothing({ target: agentRebates.idemKey });
    }
    paid += amount;
  }

  if (paid > 0 && !opts.dryRun) {
    await logTerminal(
      "info",
      "合作激励",
      `周期 ${round.code} 合作机构激励累计结算 | ${candidates.length} 笔 | 合计 ${paid.toLocaleString("en-US")} 账户额度${scaled ? "（受平台运营费预算封顶）" : ""}`,
    );
  }
  return { planned, paid, budget, scaled };
}

/** 合作机构看板：累计激励、绑定机构数、近 30 天趋势 */
export async function getAgentOverview(agentUserId: number) {
  const totals = await db
    .select({
      amount: sql<number>`coalesce(sum(${agentRebates.amount}),0)::int`,
      count: sql<number>`count(*)::int`,
      fromUsers: sql<number>`count(distinct ${agentRebates.fromUserId})::int`,
    })
    .from(agentRebates)
    .where(eq(agentRebates.agentUserId, agentUserId));
  const daily = await db
    .select({
      day: sql<string>`to_char(${agentRebates.createdAt}, 'YYYY-MM-DD')`,
      amount: sql<number>`coalesce(sum(${agentRebates.amount}),0)::int`,
    })
    .from(agentRebates)
    .where(
      and(
        eq(agentRebates.agentUserId, agentUserId),
        sql`${agentRebates.createdAt} > now() - interval '30 days'`,
      ),
    )
    .groupBy(sql`to_char(${agentRebates.createdAt}, 'YYYY-MM-DD')`)
    .orderBy(desc(sql`to_char(${agentRebates.createdAt}, 'YYYY-MM-DD')`));
  const profile = await db.select().from(agentProfiles).where(eq(agentProfiles.userId, agentUserId)).limit(1);
  return {
    profile: profile[0] ?? null,
    total: totals[0]?.amount ?? 0,
    entries: totals[0]?.count ?? 0,
    fromUsers: totals[0]?.fromUsers ?? 0,
    daily,
  };
}

/** 合作明细（管理端核对用） */
export async function listReferrals(agentUserId: number, limit = 50) {
  return db
    .select({
      userId: users.id,
      username: users.username,
      nickname: users.nickname,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(sql`users."referred_by" = ${agentUserId}`)
    .orderBy(desc(users.createdAt))
    .limit(limit);
}
