import { errorResponse, getSessionUser, ok } from "@/lib/auth";
import { currentRoundSnapshot, tickEngine } from "@/lib/engine";
import { sectorSnapshot } from "@/lib/sectors";
import { ensureBootstrap } from "@/lib/bootstrap";

export const dynamic = "force-dynamic";

/** 本期板块竞标：10 个板块榜单、阶段、倒计时、我的选择 */
export async function GET(req: Request) {
  try {
    await ensureBootstrap();
    await tickEngine();
    const period = new URL(req.url).searchParams.get("period") ?? "5m";
    const round = await currentRoundSnapshot(undefined, period as never);
    if (!round) return ok(null);
    const user = await getSessionUser();
    return ok(await sectorSnapshot(round.id, user?.id));
  } catch (err) {
    return errorResponse(err);
  }
}
