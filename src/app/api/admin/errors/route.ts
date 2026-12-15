import { desc } from "drizzle-orm";
import { db } from "@/db";
import { errorLogs } from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";
import { getSensitiveReplacementRules, replaceSensitiveWords } from "@/lib/ui-text";

export const dynamic = "force-dynamic";

/** 获取错误日志列表（消息与堆栈按后台敏感词规则替换后展示） */
export async function GET() {
  try {
    await requireScope("logs");

    const list = await db
      .select()
      .from(errorLogs)
      .orderBy(desc(errorLogs.createdAt))
      .limit(100);
    const rules = await getSensitiveReplacementRules();

    return ok({
      list: list.map((row) => ({
        ...row,
        message: replaceSensitiveWords(row.message, rules),
        stack: row.stack ? replaceSensitiveWords(row.stack, rules) : row.stack,
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
