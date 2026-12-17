import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { bets, hostingSubscriptions } from "@/db/schema";

/**
 * 每日参与额度：日常研判 + 托管认购共用一个额度。
 *
 * 为什么必须合并：v1 只有 bets，日限额只看研判记录；v2 多了托管认购这条「出钱」通道，
 * 如果各算各的，用户可以用「快频顶满 + 托管再认购」把日风险敞口翻倍。
 * 一条 SQL 同时看两张表，是这两条通道唯一的一致性来源。
 */
export function dayStartOf(now = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function todayCommitted(userId: number, now = new Date()): Promise<{ staked: number; subscribed: number; total: number }> {
  const dayStart = dayStartOf(now);
  const [stakeRow] = await db
    .select({ total: sql<number>`coalesce(sum(${bets.amount}),0)::int` })
    .from(bets)
    .where(and(eq(bets.userId, userId), gte(bets.createdAt, dayStart), eq(bets.isFake, false)));
  const [subRow] = await db
    .select({ total: sql<number>`coalesce(sum(${hostingSubscriptions.amount}),0)::int` })
    .from(hostingSubscriptions)
    .where(and(eq(hostingSubscriptions.userId, userId), gte(hostingSubscriptions.createdAt, dayStart)));
  const staked = Number(stakeRow?.total ?? 0);
  const subscribed = Number(subRow?.total ?? 0);
  return { staked, subscribed, total: staked + subscribed };
}

/** 预算校验：返回剩余可用日额度（不足时抛错由调用方决定提示文案） */
export async function assertDailyBudget(userId: number, amount: number, limit: number): Promise<{ used: number; remaining: number }> {
  const committed = await todayCommitted(userId);
  if (committed.total + amount > limit) {
    const remaining = Math.max(0, limit - committed.total);
    throw new Error(`已达每日投资上限 ${limit.toLocaleString("en-US")} 账户额度，今日剩余 ${remaining.toLocaleString("en-US")}`);
  }
  return { used: committed.total, remaining: Math.max(0, limit - committed.total - amount) };
}

/** 只算不抛：给"下单前预览"用 */
export async function dailyBudgetOf(userId: number, amount: number, limit: number) {
  const committed = await todayCommitted(userId);
  const remaining = Math.max(0, limit - committed.total);
  return {
    limit,
    used: committed.total,
    staked: committed.staked,
    subscribed: committed.subscribed,
    remaining,
    enough: committed.total + amount <= limit,
    afterRemaining: Math.max(0, remaining - amount),
  };
}
