import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { errorResponse, ok } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** 客户端平台公告：只返回已发布公告 */
export async function GET() {
  try {
    const rows = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        content: announcements.content,
        type: announcements.type,
        publishedAt: announcements.publishedAt,
        createdAt: announcements.createdAt,
      })
      .from(announcements)
      .where(eq(announcements.status, "published"))
      .orderBy(desc(announcements.publishedAt), desc(announcements.id))
      .limit(20);
    return ok(rows);
  } catch (err) {
    return errorResponse(err);
  }
}
