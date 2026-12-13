import { errorResponse, ok, requireUser } from "@/lib/auth";
import { currentRoundSnapshot } from "@/lib/engine";

/**
 * 方向型研判入口已下线（2026-12-13）
 *
 * 客户明确否掉了「看涨/看空」的玩法；DR 需求响应竞价亦已于 2026-12-14 下线并删除（auction.ts）。
 * 当前在线入口：板块竞标 POST /api/sector/bets { period, sectorKey, stake }
 *
 * 这里保留路由并返回 410，而不是直接删文件：
 *   1) 老客户端/书签会拿到明确原因，而不是 404；
 *   2) 历史方向型记录仍在结算链路里（原路退回），只是不再产生新记录。
 */
export async function POST() {
  try {
    await requireUser();
    return Response.json(
      {
        ok: false,
        code: "RETIRED",
        message: "方向型研判已下线，请改用「板块竞标」：POST /api/sector/bets { period, sectorKey, stake }",
      },
      { status: 410 },
    );
  } catch (err) {
    return errorResponse(err);
  }
}

/** 保留一个只读提示，方便老调用方排查 */
export async function GET() {
  try {
    await requireUser();
    const snapshot = await currentRoundSnapshot(undefined, "5m");
    return ok({
      retired: true,
      hint: "请改用 /api/sector/current 与 /api/sector/bets",
      currentRound: snapshot ? { code: snapshot.code, status: snapshot.status } : null,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
