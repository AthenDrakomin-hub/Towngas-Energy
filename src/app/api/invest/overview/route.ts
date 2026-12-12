import { errorResponse, ok, requireUser } from "@/lib/auth";
import { currentRoundSnapshot, tickEngine } from "@/lib/engine";
import { investorOverview, playStats } from "@/lib/invest";
import { PERIOD_KEYS, type PeriodKey } from "@/lib/constants";
import { ensureBootstrap } from "@/lib/bootstrap";

export const dynamic = "force-dynamic";

/** 我的投资总览：快频盈亏 + 托管持仓 + 今日预算 + 本期玩法热度 */
export async function GET(req: Request) {
  try {
    await ensureBootstrap();
    await tickEngine();
    const user = await requireUser();
    const url = new URL(req.url);
    const period = (PERIOD_KEYS.includes(url.searchParams.get("period") as PeriodKey)
      ? url.searchParams.get("period")
      : "5m") as PeriodKey;

    const overview = await investorOverview(user.id);
    const current = await currentRoundSnapshot(user.id, period);
    return ok({
      ...overview,
      period,
      currentRound: current
        ? {
            id: current.id,
            code: current.code,
            status: current.status,
            phase: current.phase,
            secondsToLock: current.secondsToLock,
            // 封盘后（phase=settling）前端要靠它显示「距结算」
            secondsToSettle: current.secondsToSettle,
          }
        : null,
      playStats: current ? await playStats(current.id) : [],
    });
  } catch (err) {
    return errorResponse(err);
  }
}
