import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { ledgerEntries, rounds, sectorBets } from "@/db/schema";
import { errorResponse, ok, requireUser } from "@/lib/auth";
import { getSensitiveReplacementRules, replaceSensitiveWords } from "@/lib/ui-text";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ section: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const { section } = await ctx.params;
  try {
    const user = await requireUser();
    const url = new URL(req.url);

    if (section === "sector-bets") {
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 60), 200);
      const rows = await db
        .select({
          id: sectorBets.id,
          roundId: sectorBets.roundId,
          roundCode: rounds.code,
          sectorKey: sectorBets.sectorKey,
          stake: sectorBets.stake,
          odds: sectorBets.odds,
          status: sectorBets.status,
          payout: sectorBets.payout,
          createdAt: sectorBets.createdAt,
          settledAt: sectorBets.settledAt,
          settleTime: rounds.settleTime,
          winners: rounds.sectorWinners,
          leader: rounds.sectorLeader,
        })
        .from(sectorBets)
        .innerJoin(rounds, eq(rounds.id, sectorBets.roundId))
        .where(eq(sectorBets.userId, user.id))
        .orderBy(desc(sectorBets.id))
        .limit(Math.min(limit * 5, 1000));

      // 每期每人只有一张竞标单：同一期的多个选中板块聚合为一条记录
      const groups = new Map<number, typeof rows>();
      for (const row of rows) {
        const list = groups.get(row.roundId) ?? [];
        list.push(row);
        groups.set(row.roundId, list);
      }
      const tickets = [...groups.values()].slice(0, limit).map((bets) => {
        const ordered = [...bets].reverse();
        const first = ordered[0];
        const allWon = ordered.every((b) => b.status === "won");
        const allLost = ordered.every((b) => b.status === "lost");
        const status = ordered.some((b) => b.status === "open")
          ? "open"
          : allWon
            ? "won"
            : allLost
              ? "lost"
              : ordered.some((b) => b.status === "won")
                ? "won"
                : "lost";
        const settledAt = ordered
          .map((b) => b.settledAt)
          .filter(Boolean)
          .sort((a, b) => new Date(b as Date).getTime() - new Date(a as Date).getTime())[0] ?? null;
        return {
          id: first.id,
          roundId: first.roundId,
          roundCode: first.roundCode,
          sectorKeys: ordered.map((b) => b.sectorKey),
          count: ordered.length,
          stakePerSector: first.stake,
          totalStake: ordered.reduce((sum, b) => sum + Number(b.stake), 0),
          odds: first.odds,
          status,
          payout: ordered.reduce((sum, b) => sum + Number(b.payout), 0),
          createdAt: first.createdAt,
          settledAt,
          settleTime: first.settleTime,
          winners: (first.winners ?? []).slice(0, 1),
          leader: first.leader,
        };
      });
      return ok(tickets);
    }

    if (section === "ledger") {
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 60), 300);
      const rows = await db
        .select()
        .from(ledgerEntries)
        .where(eq(ledgerEntries.userId, user.id))
        .orderBy(desc(ledgerEntries.id))
        .limit(limit);
      const rules = await getSensitiveReplacementRules();
      return ok(
        rows.map((row) => {
          const replaced = row.remark ? replaceSensitiveWords(row.remark, rules) : row.remark;
          let remark = replaced;
          if (remark) {
            remark = remark.replace(/账户额度/g, "平台额度");
            if (/后台|管理端|管理员|平台管理员|测试|模拟|mock|admin/i.test(remark)) remark = "";
          }
          return { ...row, remark };
        }),
      );
    }

    return Response.json({ ok: false, message: "未知分区" }, { status: 404 });
  } catch (err) {
    return errorResponse(err);
  }
}
