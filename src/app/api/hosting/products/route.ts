import { errorResponse, ok } from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";
import { listHostingProducts } from "@/lib/hosting";

export const dynamic = "force-dynamic";

/** 托管项目列表（可按 status 过滤：funding / running / matured / terminated） */
export async function GET(req: Request) {
  try {
    await ensureBootstrap();
    const status = new URL(req.url).searchParams.get("status") ?? undefined;
    const rows = await listHostingProducts(status ?? undefined);
    return ok({ products: rows, count: rows.length });
  } catch (err) {
    return errorResponse(err);
  }
}
