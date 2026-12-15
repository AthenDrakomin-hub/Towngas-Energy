import { errorResponse, ok, requireScope } from "@/lib/auth";
import { queryLogs } from "@/lib/logs";

export const dynamic = "force-dynamic";

/** 管理端运行日志查询 */
export async function GET(req: Request) {
  try {
    await requireScope("logs");
    const url = new URL(req.url);
    const rows = await queryLogs({
      limit: Number(url.searchParams.get("limit") ?? 120),
      level: url.searchParams.get("level") ?? "all",
      keyword: url.searchParams.get("q") ?? url.searchParams.get("keyword") ?? undefined,
    });
    return ok(rows);
  } catch (err) {
    return errorResponse(err);
  }
}
