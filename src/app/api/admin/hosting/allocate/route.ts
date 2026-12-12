import { errorResponse, ok, requireScope } from "@/lib/auth";
import { writeAdminLog } from "@/lib/admin";
import { settleHostingBids } from "@/lib/hosting";

export const dynamic = "force-dynamic";

/**
 * 手动触发某项目的额度竞价清算。
 * 正常情况下由引擎每 5 分钟自动扫描到期的竞价项目；这里用于运营提前清算或补跑。
 */
export async function POST(req: Request) {
  try {
    const admin = await requireScope("hosting");
    const body = (await req.json().catch(() => ({}))) as { productId?: number };
    const productId = Number(body.productId ?? 0);
    if (!productId) return Response.json({ ok: false, message: "缺少 productId" }, { status: 400 });

    const result = await settleHostingBids(productId);
    await writeAdminLog(admin, "hosting.allocate", "hosting_product", productId, result);
    return ok(result);
  } catch (err) {
    return errorResponse(err);
  }
}
