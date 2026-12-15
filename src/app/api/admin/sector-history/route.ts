import { desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { rounds, sectorBets } from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";
import { SECTORS } from "@/lib/sectors";

export const dynamic = "force-dynamic";

const SECTOR_KEYS = SECTORS.map((s) => s.key);

/**
 * 10选5 历史中标数据：开奖列表 + 板块频次 + 遗漏/连出 + 滚动趋势
 * GET /api/admin/sector-history?limit=60
 */
export async function GET(req: Request) {
  try {
    await requireScope("rounds");
    const url = new URL(req.url);
    const limit = Math.min(200, Math.max(10, Number(url.searchParams.get("limit") || 60)));

    const roundRows = await db
      .select({
        id: rounds.id,
        code: rounds.code,
        settleTime: rounds.settleTime,
        startTime: rounds.startTime,
        status: rounds.status,
        sectorWinners: rounds.sectorWinners,
        sectorLeader: rounds.sectorLeader,
        resultSource: rounds.resultSource,
        participants: rounds.participants,
      })
      .from(rounds)
      .where(eq(rounds.periodType, "5m"))
      .orderBy(desc(rounds.settleTime), desc(rounds.id))
      .limit(limit);

    const roundIds = roundRows.map((r) => r.id);
    const betAgg = new Map<number, { bets: number; stake: number; participants: number }>();
    if (roundIds.length) {
      const aggRows = await db
        .select({
          roundId: sectorBets.roundId,
          bets: sql<number>`count(distinct ${sectorBets.userId})::int`,
          stake: sql<number>`coalesce(sum(${sectorBets.stake}),0)::int`,
          participants: sql<number>`count(distinct ${sectorBets.userId})::int`,
        })
        .from(sectorBets)
        .where(inArray(sectorBets.roundId, roundIds))
        .groupBy(sectorBets.roundId);
      for (const row of aggRows) {
        betAgg.set(row.roundId, { bets: row.bets, stake: row.stake, participants: row.participants });
      }
    }

    const history = roundRows
      .map((r) => {
        const winners = (r.sectorWinners ?? []).filter((k) => SECTOR_KEYS.includes(k)).slice(0, 1);
        const agg = betAgg.get(r.id);
        return {
          id: r.id,
          code: r.code,
          settleTime: r.settleTime,
          startTime: r.startTime,
          status: r.status,
          winners,
          resultSource: r.resultSource ?? "",
          preset: r.resultSource === "admin_preset",
          bets: agg?.bets ?? 0,
          stake: agg?.stake ?? 0,
          participants: agg?.participants ?? r.participants ?? 0,
          settled: r.status === "settled" && winners.length === 1,
        };
      })
      .filter((r) => r.settled);

    const totalRounds = history.length;
    const counts = new Map<string, number>(SECTOR_KEYS.map((k) => [k, 0]));
    const lastWon = new Map<string, string>();
    const missStreak = new Map<string, number>(SECTOR_KEYS.map((k) => [k, 0]));
    const openMiss = new Map<string, boolean>(SECTOR_KEYS.map((k) => [k, true]));

    // 按时间从新到旧计算频次与当前遗漏
    for (const round of history) {
      const winnerSet = new Set(round.winners);
      for (const key of SECTOR_KEYS) {
        if (winnerSet.has(key)) {
          counts.set(key, (counts.get(key) ?? 0) + 1);
          if (!lastWon.has(key)) lastWon.set(key, round.settleTime.toISOString());
          openMiss.set(key, false);
        } else if (openMiss.get(key)) {
          missStreak.set(key, (missStreak.get(key) ?? 0) + 1);
        }
      }
    }

    const frequency = SECTORS.map((sector) => {
      const count = counts.get(sector.key) ?? 0;
      return {
        key: sector.key,
        label: sector.label,
        short: sector.short,
        count,
        rate: totalRounds > 0 ? count / totalRounds : 0,
        lastWonAt: lastWon.get(sector.key) ?? null,
        missStreak: missStreak.get(sector.key) ?? 0,
      };
    }).sort((a, b) => b.count - a.count || a.missStreak - b.missStreak);

    // 滚动趋势：按时间正序，对 TOP 6 热门板块计算最近 10 期滚动中标次数
    const topKeys = frequency.slice(0, 6).map((f) => f.key);
    const chronological = [...history].reverse();
    const windowSize = Math.min(10, Math.max(3, Math.floor(totalRounds / 3) || 3));
    const trend = chronological.map((round, index) => {
      const slice = chronological.slice(Math.max(0, index - windowSize + 1), index + 1);
      const point: { code: string; time: string } & Record<string, string | number> = {
        code: round.code,
        time: round.settleTime.toISOString(),
      };
      for (const key of topKeys) {
        point[key] = slice.filter((r) => r.winners.includes(key)).length;
      }
      return point;
    });

    const hot = frequency[0] ?? null;
    const cold = [...frequency].sort((a, b) => a.count - b.count || b.missStreak - a.missStreak)[0] ?? null;
    const totalStake = history.reduce((s, r) => s + r.stake, 0);
    const totalParticipants = history.reduce((s, r) => s + r.participants, 0);
    const presetCount = history.filter((r) => r.preset).length;

    return ok({
      summary: {
        totalRounds,
        hot,
        cold,
        avgParticipants: totalRounds ? Math.round(totalParticipants / totalRounds) : 0,
        avgStake: totalRounds ? Math.round(totalStake / totalRounds) : 0,
        presetCount,
        trendWindow: windowSize,
        generatedAt: new Date().toISOString(),
      },
      sectors: SECTORS,
      topKeys,
      frequency,
      trend,
      history,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
