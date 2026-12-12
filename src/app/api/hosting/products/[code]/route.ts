import { errorResponse, ok } from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";
import { hostingProjectDetail } from "@/lib/hosting";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ code: string }> };

/** 托管项目详情：产品 + 最近 12 期考核 + 累计分红 */
export async function GET(_req: Request, ctx: Ctx) {
  try {
    await ensureBootstrap();
    const { code } = await ctx.params;
    const detail = await hostingProjectDetail(/^\d+$/.test(code) ? Number(code) : code);
    if (!detail) return Response.json({ ok: false, code: "NOT_FOUND", message: "项目不存在" }, { status: 404 });
    return ok(detail);
  } catch (err) {
    return errorResponse(err);
  }
}
