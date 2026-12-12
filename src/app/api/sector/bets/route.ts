import { errorResponse, ok, requireUser } from "@/lib/auth";
import { currentRoundSnapshot, tickEngine } from "@/lib/engine";
import { placeSectorBet, sectorSnapshot } from "@/lib/sectors";

export const dynamic = "force-dynamic";

/** 下注：{ period, sectorKey, stake }，每期最多 5 个板块 */
export async function POST(req: Request) {
  try {
    await tickEngine();
    const user = await requireUser();
    const body = (await req.json().catch(() => ({}))) as { period?: string; sectorKey?: string; stake?: number };
    const round = await currentRoundSnapshot(user.id, (body.period ?? "5m") as never);
    if (!round) return Response.json({ ok: false, message: "本期尚未开盘" }, { status: 503 });

    const result = await placeSectorBet({
      userId: user.id,
      roundId: round.id,
      sectorKey: String(body.sectorKey ?? ""),
      stake: Number(body.stake ?? 0),
    });
    return ok({ ...result, snapshot: await sectorSnapshot(round.id, user.id) });
  } catch (err) {
    return errorResponse(err);
  }
}
