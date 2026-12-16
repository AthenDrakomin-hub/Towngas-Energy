import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessions, supportConversations, supportMessages, userPhones, users } from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** 管理端客服会话列表 */
export async function GET() {
  try {
    await requireScope("support");
    const rows = await db
      .select({
        id: supportConversations.id,
        userId: supportConversations.userId,
        visitorKey: supportConversations.visitorKey,
        status: supportConversations.status,
        lastMessageAt: supportConversations.lastMessageAt,
        updatedAt: supportConversations.updatedAt,
        createdAt: supportConversations.createdAt,
        username: users.username,
        nickname: users.nickname,
        role: users.role,
        phone: sql<string | null>`(select phone from ${userPhones} where ${userPhones.userId} = ${supportConversations.userId} limit 1)`,
        lastIp: sql<string | null>`(select ip from ${sessions} where ${sessions.userId} = ${supportConversations.userId} order by ${sessions.createdAt} desc limit 1)`,
        lastMessage: sql<string | null>`(select content from ${supportMessages} where ${supportMessages.conversationId} = ${supportConversations.id} order by ${supportMessages.id} desc limit 1)`,
        unread: sql<number>`(select count(*)::int from ${supportMessages} where ${supportMessages.conversationId} = ${supportConversations.id} and ${supportMessages.senderRole} = 'user' and ${supportMessages.readAt} is null)`,
      })
      .from(supportConversations)
      .leftJoin(users, eq(users.id, supportConversations.userId))
      .orderBy(desc(supportConversations.updatedAt))
      .limit(100);

    return ok({
      list: rows,
      summary: {
        total: rows.length,
        open: rows.filter((r) => r.status === "open").length,
        unread: rows.reduce((sum, r) => sum + Number(r.unread ?? 0), 0),
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
