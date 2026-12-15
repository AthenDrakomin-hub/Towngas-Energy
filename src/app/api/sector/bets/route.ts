import { errorResponse, ok, requireUser } from "@/lib/auth";
import { currentRoundSnapshot, tickEngine } from "@/lib/engine";
import { placeSectorTicket, sectorSnapshot } from "@/lib/sectors";

export const dynamic = "force-dynamic";

/**
 * 提交本期竞标单：{ period, sectorKeys: string[], stake }
 * 每期每人一单，可选 1–5 个板块；兼容旧字段 sectorKey（视为只选 1 个板块）。
 */
export async function POST(req: Request) {
  try {
    await tickEngine();
    const user = await requireUser();
    const body = (await req.json().catch(() => ({}))) as {
      period?: string;
      sectorKeys?: unknown;
      sectorKey?: string;
      stake?: number;
    };
    const round = await currentRoundSnapshot(user.id, (body.period ?? "5m") as never);
    if (!round) return Response.json({ ok: false, message: "本期尚未开盘" }, { status: 503 });

    const keys = Array.isArray(body.sectorKeys)
      ? body.sectorKeys.map((k) => String(k))
      : body.sectorKey
        ? [String(body.sectorKey)]
        : [];

    const result = await placeSectorTicket({
      userId: user.id,
      roundId: round.id,
      sectorKeys: keys,
      stake: Number(body.stake ?? 0),
    });
    return ok({ ...result, snapshot: await sectorSnapshot(round.id, user.id) });
  } catch (err) {
    return errorResponse(err);
  }
}
