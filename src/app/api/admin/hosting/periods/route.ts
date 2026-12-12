import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { hostingPeriods } from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";
import { writeAdminLog } from "@/lib/admin";
import { settleHostingPeriod } from "@/lib/hosting";

export const dynamic = "force-dynamic";

/** 托管考核期列表 */
export async function GET(req: Request) {
  try {
    await requireScope("hosting");
    const productId = Number(new URL(req.url).searchParams.get("productId") ?? 0);
    if (!productId) return Response.json({ ok: false, message: "缺少 productId" }, { status: 400 });
    const rows = await db
      .select()
      .from(hostingPeriods)
      .where(eq(hostingPeriods.productId, productId))
      .orderBy(desc(hostingPeriods.periodKey))
      .limit(36);
    return ok({ periods: rows });
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * 录入/结算某一期：有真实表计读数就传 actualKwh，没有就由基准派生（source=derived）。
 * 幂等：(product_id, period_key) 唯一 + 分红 idemKey，重复点击不会二次分红。
 */
export async function POST(req: Request) {
  try {
    const admin = await requireScope("hosting");
    const body = (await req.json().catch(() => ({}))) as {
      productId?: number;
      periodKey?: string;
      actualKwh?: number;
      hddCur?: number;
      cddCur?: number;
    };
    const productId = Number(body.productId ?? 0);
    const periodKey = String(body.periodKey ?? "");
    if (!productId) return Response.json({ ok: false, message: "缺少 productId" }, { status: 400 });
    if (!/^\d{4}-\d{2}$/.test(periodKey)) {
      return Response.json({ ok: false, message: "periodKey 需为 YYYY-MM" }, { status: 400 });
    }

    const result = await settleHostingPeriod({
      productId,
      periodKey,
      meter: {
        actualKwh: Number.isFinite(Number(body.actualKwh)) ? Number(body.actualKwh) : undefined,
        hddCur: Number.isFinite(Number(body.hddCur)) ? Number(body.hddCur) : undefined,
        cddCur: Number.isFinite(Number(body.cddCur)) ? Number(body.cddCur) : undefined,
        source: body.actualKwh ? "meter" : "derived",
      },
    });

    await writeAdminLog(admin, "hosting.settlePeriod", "hosting_product", productId, { periodKey, ...result });
    return ok(result);
  } catch (err) {
    return errorResponse(err);
  }
}
