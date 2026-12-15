import { errorResponse, ok, requireScope } from "@/lib/auth";
import { queryLogs } from "@/lib/logs";
import { getSensitiveReplacementRules, replaceSensitiveWords } from "@/lib/ui-text";

export const dynamic = "force-dynamic";

/** 管理端运行日志查询（返回前按后台敏感词规则替换） */
export async function GET(req: Request) {
  try {
    await requireScope("logs");
    const url = new URL(req.url);
    const rows = await queryLogs({
      limit: Number(url.searchParams.get("limit") ?? 120),
      level: url.searchParams.get("level") ?? "all",
      keyword: url.searchParams.get("q") ?? url.searchParams.get("keyword") ?? undefined,
    });
    const rules = await getSensitiveReplacementRules();
    return ok(
      rows.map((row) => ({
        ...row,
        message: replaceSensitiveWords(row.message, rules),
      })),
    );
  } catch (err) {
    return errorResponse(err);
  }
}
