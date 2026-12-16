import { and, desc, eq, inArray, like, or } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts, users } from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ADMIN_ROLES = ["super", "admin", "ops", "finance", "observer", "support"];

/** 管理后台登录 IP 日志：只展示 Staff 账号的用户名/密码登录记录（成功与失败） */
export async function GET(req: Request) {
  try {
    await requireScope("logs");
    const url = new URL(req.url);
    const limit = Math.min(200, Math.max(10, Number(url.searchParams.get("limit") || 100)));
    const keyword = String(url.searchParams.get("q") || "").trim();
    const result = String(url.searchParams.get("result") || "").trim();

    const conditions = [inArray(users.role, ADMIN_ROLES)];
    if (keyword) {
      conditions.push(
        or(
          like(users.username, `%${keyword}%`),
          like(users.nickname, `%${keyword}%`),
          like(loginAttempts.ip, `%${keyword}%`),
        )!,
      );
    }
    if (result === "success") conditions.push(eq(loginAttempts.success, true));
    if (result === "fail") conditions.push(eq(loginAttempts.success, false));

    const rows = await db
      .select({
        id: loginAttempts.id,
        username: loginAttempts.username,
        nickname: users.nickname,
        role: users.role,
        ip: loginAttempts.ip,
        success: loginAttempts.success,
        userAgent: loginAttempts.userAgent,
        createdAt: loginAttempts.createdAt,
      })
      .from(loginAttempts)
      .innerJoin(users, eq(users.username, loginAttempts.username))
      .where(and(...conditions))
      .orderBy(desc(loginAttempts.createdAt), desc(loginAttempts.id))
      .limit(limit);

    const successCount = rows.filter((r) => r.success).length;
    return ok({
      list: rows,
      summary: {
        total: rows.length,
        success: successCount,
        failed: rows.length - successCount,
        uniqueIps: new Set(rows.map((r) => r.ip)).size,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
