import { errorResponse, ok, requireUser } from "@/lib/auth";
import { listChasePlans, stopChasePlan } from "@/lib/chase";

export const dynamic = "force-dynamic";

/** 我的连续计划（历史功能，只读） */
export async function GET() {
  try {
    const user = await requireUser();
    return ok({ plans: await listChasePlans(user.id) });
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * 新建连续计划已下线（2026-12-13）
 * 「连续倍投」属于方向型玩法，统一收口到需求响应竞价。
 */
export async function POST() {
  try {
    await requireUser();
    return Response.json(
      {
        ok: false,
        code: "RETIRED",
        message: "连续倍投计划已下线，请改用「板块竞标」：POST /api/sector/bets",
      },
      { status: 410 },
    );
  } catch (err) {
    return errorResponse(err);
  }
}

/** 停止历史计划：允许，用于收尾 */
export async function DELETE(req: Request) {
  try {
    const user = await requireUser();
    const planId = Number(new URL(req.url).searchParams.get("planId") ?? 0);
    if (!planId) return Response.json({ ok: false, message: "缺少 planId" }, { status: 400 });
    const plans = await listChasePlans(user.id, 200);
    if (!plans.some((p) => p.id === planId)) {
      return Response.json({ ok: false, message: "计划不存在或不属于当前账号" }, { status: 403 });
    }
    await stopChasePlan(planId, "stopped", "用户手动停止");
    return ok({ planId, status: "stopped" });
  } catch (err) {
    return errorResponse(err);
  }
}
