import { errorResponse, requireUser } from "@/lib/auth";

/**
 * v1 方向型下注接口已下线（2026-12-13）
 * 参与入口：POST /api/auction/bids（需求响应竞价）
 */
type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: Request, _ctx: Ctx) {
  try {
    await requireUser();
    return Response.json(
      {
        ok: false,
        code: "RETIRED",
        message: "该接口已下线，请改用「板块竞标」：POST /api/sector/bets { period, amountKw, price }",
      },
      { status: 410 },
    );
  } catch (err) {
    return errorResponse(err);
  }
}
