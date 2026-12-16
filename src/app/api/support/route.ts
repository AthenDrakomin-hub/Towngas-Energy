import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { supportConversations, supportMessages } from "@/db/schema";
import { errorResponse, getSessionUser, ok } from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";

export const dynamic = "force-dynamic";

type Identity = {
  userId: number | null;
  visitorKey: string | null;
};

async function identify(req: Request): Promise<Identity> {
  const user = await getSessionUser().catch(() => null);
  const url = new URL(req.url);
  const key = (req.headers.get("x-support-visitor") || url.searchParams.get("visitorKey") || "").trim();
  return {
    userId: user?.id ?? null,
    visitorKey: key ? key.slice(0, 64) : null,
  };
}

async function findConversation(identity: Identity) {
  if (identity.userId) {
    const rows = await db
      .select()
      .from(supportConversations)
      .where(eq(supportConversations.userId, identity.userId))
      .orderBy(desc(supportConversations.id))
      .limit(1);
    return rows[0] ?? null;
  }
  if (!identity.visitorKey) return null;
  const rows = await db
    .select()
    .from(supportConversations)
    .where(
      and(isNull(supportConversations.userId), eq(supportConversations.visitorKey, identity.visitorKey)),
    )
    .orderBy(desc(supportConversations.id))
    .limit(1);
  return rows[0] ?? null;
}

async function loadMessages(conversationId: number) {
  return db
    .select({
      id: supportMessages.id,
      senderRole: supportMessages.senderRole,
      content: supportMessages.content,
      createdAt: supportMessages.createdAt,
    })
    .from(supportMessages)
    .where(eq(supportMessages.conversationId, conversationId))
    .orderBy(asc(supportMessages.id))
    .limit(300);
}

/** 客户端客服：读取当前用户或访客的最新会话 */
export async function GET(req: Request) {
  try {
    await ensureBootstrap();
    const identity = await identify(req);
    if (!identity.userId && !identity.visitorKey) {
      return ok({ conversation: null, messages: [] });
    }
    const conversation = await findConversation(identity);
    if (!conversation) return ok({ conversation: null, messages: [] });
    const messages = await loadMessages(conversation.id);
    return ok({ conversation, messages });
  } catch (err) {
    return errorResponse(err);
  }
}

/** 客户端客服：发送消息，无会话时自动创建 */
export async function POST(req: Request) {
  try {
    await ensureBootstrap();
    const identity = await identify(req);
    if (!identity.userId && !identity.visitorKey) {
      return Response.json({ ok: false, message: "缺少访客标识" }, { status: 400 });
    }
    const body = (await req.json().catch(() => ({}))) as { content?: string; visitorKey?: string };
    const content = String(body.content ?? "").trim();
    if (!content) return Response.json({ ok: false, message: "请输入咨询内容" }, { status: 400 });
    if (content.length > 600) {
      return Response.json({ ok: false, message: "单条消息最多 600 字" }, { status: 400 });
    }

    let conversation = await findConversation(identity);
    const now = new Date();
    if (!conversation) {
      const created = await db
        .insert(supportConversations)
        .values({
          userId: identity.userId,
          visitorKey: identity.userId ? null : identity.visitorKey,
          status: "open",
          lastMessageAt: now,
          updatedAt: now,
        })
        .returning();
      conversation = created[0];
    }

    await db.insert(supportMessages).values({
      conversationId: conversation.id,
      senderRole: "user",
      senderId: identity.userId,
      content,
    });
    await db
      .update(supportConversations)
      .set({ status: "open", lastMessageAt: now, updatedAt: now })
      .where(eq(supportConversations.id, conversation.id));

    const messages = await loadMessages(conversation.id);
    return ok({ conversation: { ...conversation, status: "open" }, messages });
  } catch (err) {
    return errorResponse(err);
  }
}
