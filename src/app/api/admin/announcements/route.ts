import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";
import { writeAdminLog } from "@/lib/admin";
import { logTerminal } from "@/lib/logs";

export const dynamic = "force-dynamic";

const TYPES = ["info", "warning", "maintenance", "signal"];
const STATUSES = ["draft", "published", "offline"];

export async function GET() {
  try {
    await requireScope("content");
    const rows = await db.select().from(announcements).orderBy(desc(announcements.createdAt), desc(announcements.id)).limit(200);
    return ok(rows);
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireScope("content");
    const body = (await req.json().catch(() => ({}))) as {
      title?: string;
      content?: string;
      type?: string;
      status?: string;
    };
    const title = String(body.title ?? "").trim();
    const content = String(body.content ?? "").trim();
    const type = TYPES.includes(String(body.type)) ? String(body.type) : "info";
    const status = STATUSES.includes(String(body.status)) ? String(body.status) : "published";
    if (!title || title.length > 80) return Response.json({ ok: false, message: "标题需为 1–80 字" }, { status: 400 });
    if (!content || content.length > 2000) return Response.json({ ok: false, message: "内容需为 1–2000 字" }, { status: 400 });

    const now = new Date();
    const created = await db
      .insert(announcements)
      .values({
        title,
        content,
        type,
        status,
        publishedAt: status === "published" ? now : null,
      })
      .returning();
    await writeAdminLog(admin, "announcement.create", "announcement", String(created[0].id), { title, type, status });
    await logTerminal("info", "公告", `后台发布公告「${title}」 | 状态=${status}`);
    return ok(created[0]);
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireScope("content");
    const body = (await req.json().catch(() => ({}))) as {
      id?: number;
      title?: string;
      content?: string;
      type?: string;
      status?: string;
    };
    const id = Number(body.id);
    if (!Number.isFinite(id)) return Response.json({ ok: false, message: "公告不存在" }, { status: 404 });
    const existing = (await db.select().from(announcements).where(eq(announcements.id, id)).limit(1))[0];
    if (!existing) return Response.json({ ok: false, message: "公告不存在" }, { status: 404 });

    const patch: Record<string, unknown> = {};
    if (body.title !== undefined) {
      const title = String(body.title).trim();
      if (!title || title.length > 80) return Response.json({ ok: false, message: "标题需为 1–80 字" }, { status: 400 });
      patch.title = title;
    }
    if (body.content !== undefined) {
      const content = String(body.content).trim();
      if (!content || content.length > 2000) return Response.json({ ok: false, message: "内容需为 1–2000 字" }, { status: 400 });
      patch.content = content;
    }
    if (body.type !== undefined && TYPES.includes(String(body.type))) patch.type = String(body.type);
    if (body.status !== undefined) {
      const status = String(body.status);
      if (!STATUSES.includes(status)) return Response.json({ ok: false, message: "状态不合法" }, { status: 400 });
      patch.status = status;
      if (status === "published" && !existing.publishedAt) patch.publishedAt = new Date();
      if (status === "published") patch.publishedAt = new Date();
    }
    if (Object.keys(patch).length) {
      await db.update(announcements).set(patch).where(eq(announcements.id, id));
      await writeAdminLog(admin, "announcement.update", "announcement", String(id), { fields: Object.keys(patch) });
    }
    return ok({ updated: Object.keys(patch) });
  } catch (err) {
    return errorResponse(err);
  }
}
