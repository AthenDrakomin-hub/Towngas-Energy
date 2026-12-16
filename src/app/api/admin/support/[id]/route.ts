import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  hostingSubscriptions,
  sectorBets,
  sessions,
  supportConversations,
  supportMessages,
  userPhones,
  users,
} from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function loadConversation(id: number) {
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
    })
    .from(supportConversations)
    .leftJoin(users, eq(users.id, supportConversations.userId))
    .where(eq(supportConversations.id, id))
    .limit(1);
  return rows[0] ?? null;
}

async function loadMessages(id: number) {
  return db
    .select({
      id: supportMessages.id,
      conversationId: supportMessages.conversationId,
      senderRole: supportMessages.senderRole,
      senderId: supportMessages.senderId,
      content: supportMessages.content,
      readAt: supportMessages.readAt,
      createdAt: supportMessages.createdAt,
    })
    .from(supportMessages)
    .where(eq(supportMessages.conversationId, id))
    .orderBy(asc(supportMessages.id))
    .limit(300);
}

/** 客服会话详情：打开即把用户消息标记为已读 */
export async function GET(_req: Request, ctx: Ctx) {
  try {
    await requireScope("support");
    const id = Number((await ctx.params).id);
    if (!Number.isFinite(id)) return Response.json({ ok: false, message: "会话不存在" }, { status: 404 });
    const conversation = await loadConversation(id);
    if (!conversation) return Response.json({ ok: false, message: "会话不存在" }, { status: 404 });
    await db
      .update(supportMessages)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(supportMessages.conversationId, id),
          eq(supportMessages.senderRole, "user"),
          isNull(supportMessages.readAt),
        ),
      );
    const messages = await loadMessages(id);

    let customer: {
      balance: number;
      frozen: number;
      kycStatus: string | null;
      createdAt: string | null;
      lastLoginAt: string | null;
      betTotal: number;
      betPending: number;
      hostingActive: number;
    } | null = null;
    if (conversation.userId) {
      const [accountRow] = await db
        .select({
          balance: accounts.balance,
          frozen: accounts.frozen,
          kycStatus: users.kycStatus,
          createdAt: users.createdAt,
          lastLoginAt: users.lastLoginAt,
        })
        .from(users)
        .leftJoin(accounts, eq(accounts.userId, users.id))
        .where(eq(users.id, conversation.userId))
        .limit(1);
      const [betRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          pending: sql<number>`count(*) filter (where ${sectorBets.status} = 'open')::int`,
        })
        .from(sectorBets)
        .where(eq(sectorBets.userId, conversation.userId));
      const [hostingRow] = await db
        .select({
          active: sql<number>`count(*) filter (where ${hostingSubscriptions.status} = 'active')::int`,
        })
        .from(hostingSubscriptions)
        .where(eq(hostingSubscriptions.userId, conversation.userId));
      if (accountRow) {
        customer = {
          balance: Number(accountRow.balance ?? 0),
          frozen: Number(accountRow.frozen ?? 0),
          kycStatus: accountRow.kycStatus ?? "unverified",
          createdAt: accountRow.createdAt ? accountRow.createdAt.toISOString() : null,
          lastLoginAt: accountRow.lastLoginAt ? accountRow.lastLoginAt.toISOString() : null,
          betTotal: betRow?.total ?? 0,
          betPending: betRow?.pending ?? 0,
          hostingActive: hostingRow?.active ?? 0,
        };
      }
    }

    return ok({ conversation, messages, customer });
  } catch (err) {
    return errorResponse(err);
  }
}

/** 客服回复消息 */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const admin = await requireScope("support");
    const id = Number((await ctx.params).id);
    if (!Number.isFinite(id)) return Response.json({ ok: false, message: "会话不存在" }, { status: 404 });
    const conversation = await loadConversation(id);
    if (!conversation) return Response.json({ ok: false, message: "会话不存在" }, { status: 404 });

    const body = (await req.json().catch(() => ({}))) as { content?: string };
    const content = String(body.content ?? "").trim();
    if (!content) return Response.json({ ok: false, message: "请输入回复内容" }, { status: 400 });
    if (content.length > 800) return Response.json({ ok: false, message: "单条回复最多 800 字" }, { status: 400 });

    const now = new Date();
    await db.insert(supportMessages).values({
      conversationId: id,
      senderRole: "support",
      senderId: admin.id,
      content,
    });
    await db
      .update(supportConversations)
      .set({ status: "replied", lastMessageAt: now, updatedAt: now })
      .where(eq(supportConversations.id, id));
    await db
      .update(supportMessages)
      .set({ readAt: now })
      .where(
        and(
          eq(supportMessages.conversationId, id),
          eq(supportMessages.senderRole, "user"),
          isNull(supportMessages.readAt),
        ),
      );
    const messages = await loadMessages(id);
    return ok({ messages });
  } catch (err) {
    return errorResponse(err);
  }
}

/** 修改会话状态：open | replied | closed */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    await requireScope("support");
    const id = Number((await ctx.params).id);
    if (!Number.isFinite(id)) return Response.json({ ok: false, message: "会话不存在" }, { status: 404 });
    const body = (await req.json().catch(() => ({}))) as { status?: string };
    const status = String(body.status ?? "");
    if (!["open", "replied", "closed"].includes(status)) {
      return Response.json({ ok: false, message: "状态不合法" }, { status: 400 });
    }
    await db
      .update(supportConversations)
      .set({ status, updatedAt: new Date() })
      .where(eq(supportConversations.id, id));
    return ok({ status });
  } catch (err) {
    return errorResponse(err);
  }
}
