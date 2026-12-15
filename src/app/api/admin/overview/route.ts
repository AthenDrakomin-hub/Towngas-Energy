import { desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { hostingSeedPlans, rounds, sectorBets, users } from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";
import { listHostingProducts } from "@/lib/hosting";

export const dynamic = "force-dynamic";

/** 管理端总览：当前主线（10选5 + 节能托管 + 用户/KYC） */
export async function GET() {
  try {
    await requireScope("dashboard");
    await ensureBootstrap();

    const [latestRound] = await db
      .select({
        id: rounds.id,
        code: rounds.code,
        status: rounds.status,
        startTime: rounds.startTime,
        settleTime: rounds.settleTime,
        sectorWinners: rounds.sectorWinners,
        sectorLeader: rounds.sectorLeader,
      })
      .from(rounds)
      .where(eq(rounds.periodType, "5m"))
      .orderBy(desc(rounds.id))
      .limit(1);

    let sectorStats = { bets: 0, participants: 0, stake: 0 };
    if (latestRound) {
      const [agg] = await db
        .select({
          bets: sql<number>`count(*)::int`,
          participants: sql<number>`count(distinct ${sectorBets.userId})::int`,
          stake: sql<number>`coalesce(sum(${sectorBets.stake}),0)::int`,
        })
        .from(sectorBets)
        .where(eq(sectorBets.roundId, latestRound.id));
      if (agg) sectorStats = agg;
    }

    const recentRounds = await db
      .select({
        id: rounds.id,
        code: rounds.code,
        status: rounds.status,
        settleTime: rounds.settleTime,
        sectorWinners: rounds.sectorWinners,
      })
      .from(rounds)
      .where(eq(rounds.periodType, "5m"))
      .orderBy(desc(rounds.id))
      .limit(6);

    const hostingRaw = await listHostingProducts();
    const hosting = hostingRaw.map((p) => {
      const progressBp = p.totalQuota > 0 ? Math.round((p.raised / p.totalQuota) * 10000) : 0;
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        status: p.status,
        raised: p.raised,
        totalQuota: p.totalQuota,
        remaining: Math.max(0, p.totalQuota - p.raised),
        progressBp,
        seedPaused: Boolean((p as { seedPaused?: boolean }).seedPaused),
      };
    });
    const [planAgg] = await db
      .select({
        total: sql<number>`count(*)::int`,
        pending: sql<number>`count(*) filter (where ${hostingSeedPlans.appliedAt} is null)::int`,
      })
      .from(hostingSeedPlans);

    const [userAgg] = await db
      .select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where status = 'active')::int`,
        users: sql<number>`count(*) filter (where role = 'user')::int`,
        pendingKyc: sql<number>`count(*) filter (where kyc_status = 'pending' and real_name is not null and real_name <> '')::int`,
        todayNew: sql<number>`count(*) filter (where created_at >= date_trunc('day', now()))::int`,
      })
      .from(users);

    return ok({
      round: latestRound ?? null,
      sectorStats,
      recentRounds,
      hosting: {
        products: hosting,
        fundingCount: hosting.filter((p) => p.status === "funding").length,
        runningCount: hosting.filter((p) => p.status === "running").length,
        raised: hosting.reduce((s, p) => s + p.raised, 0),
        quota: hosting.reduce((s, p) => s + p.totalQuota, 0),
        planTotal: planAgg?.total ?? 0,
        planPending: planAgg?.pending ?? 0,
      },
      users: userAgg ?? { total: 0, active: 0, users: 0, pendingKyc: 0, todayNew: 0 },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
