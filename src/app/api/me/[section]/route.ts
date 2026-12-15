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
        .limit(limit);
      return ok(rows);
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
        rows.map((row) => ({
          ...row,
          remark: row.remark ? replaceSensitiveWords(row.remark, rules) : row.remark,
        })),
      );
    }

    return Response.json({ ok: false, message: "未知分区" }, { status: 404 });
  } catch (err) {
    return errorResponse(err);
  }
}
