import { eq, notInArray, isNotNull, or } from "drizzle-orm";
import { db } from "@/db";
import { notifications, users } from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";
import { writeAdminLog } from "@/lib/admin";
import { logTerminal } from "@/lib/logs";
import { normalizeKycStatus, type KycStatus } from "@/lib/kyc";

export const dynamic = "force-dynamic";

/** 后台实名认证审核列表 */
export async function GET(req: Request) {
  try {
    await requireScope("users");
    const { searchParams } = new URL(req.url);
    const filter = String(searchParams.get("status") ?? "all");
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        nickname: users.nickname,
        realName: users.realName,
        idCard: users.idCard,
        kycStatus: users.kycStatus,
        kycSubmittedAt: users.kycSubmittedAt,
        kycReviewedAt: users.kycReviewedAt,
        kycReviewNote: users.kycReviewNote,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(
        or(
          isNotNull(users.realName),
          notInArray(users.kycStatus, ["unverified"]),
        ),
      )
      .limit(300);

    const list = rows
      .map((row) => ({
        ...row,
        status: normalizeKycStatus({ kycStatus: row.kycStatus, realName: row.realName, idCard: row.idCard }),
      }))
      .filter((row) => (filter === "all" ? true : row.status === filter))
      .sort((a, b) => {
        const rank: Record<KycStatus, number> = { pending: 0, rejected: 1, verified: 2, unverified: 3 };
        return rank[a.status] - rank[b.status];
      });

    const counts = { pending: 0, verified: 0, rejected: 0 };
    for (const row of rows) {
      const status = normalizeKycStatus({ kycStatus: row.kycStatus, realName: row.realName, idCard: row.idCard });
      if (status === "pending") counts.pending += 1;
      else if (status === "verified") counts.verified += 1;
      else if (status === "rejected") counts.rejected += 1;
    }

    return ok({ list, counts });
  } catch (err) {
    return errorResponse(err);
  }
}

/** 审核通过 / 驳回：后端闭环 */
export async function POST(req: Request) {
  try {
    const admin = await requireScope("users");
    const body = (await req.json().catch(() => ({}))) as {
      userId?: number;
      action?: string;
      note?: string;
    };
    const userId = Number(body.userId ?? 0);
    const action = String(body.action ?? "");
    if (!userId || (action !== "approve" && action !== "reject")) {
      return Response.json({ ok: false, message: "参数错误" }, { status: 400 });
    }
    const [target] = await db
      .select({
        id: users.id,
        username: users.username,
        realName: users.realName,
        idCard: users.idCard,
        kycStatus: users.kycStatus,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!target) return Response.json({ ok: false, message: "用户不存在" }, { status: 404 });
    const current = normalizeKycStatus({
      kycStatus: target.kycStatus,
      realName: target.realName,
      idCard: target.idCard,
    });
    if (current !== "pending") {
      return Response.json({ ok: false, message: "该用户当前没有待审核的实名申请" }, { status: 400 });
    }

    const note = String(body.note ?? "").trim().slice(0, 300);
    const approved = action === "approve";
    if (!approved && !note) {
      return Response.json({ ok: false, message: "驳回时请填写原因" }, { status: 400 });
    }

    await db
      .update(users)
      .set({
        kycStatus: approved ? "verified" : "rejected",
        kycReviewedAt: new Date(),
        kycReviewNote: note,
      })
      .where(eq(users.id, userId));

    await db.insert(notifications).values({
      userId,
      title: approved ? "实名认证已通过" : "实名认证未通过",
      content: approved
        ? "您的实名认证资料已通过后台审核。"
        : `您的实名认证资料未通过审核${note ? `：${note}` : ""}，可修改资料后重新提交。`,
      type: approved ? "success" : "warning",
    });
    await writeAdminLog(admin, `kyc.${action}`, "user", String(userId), { note });
    await logTerminal("warn", "实名", `后台${approved ? "通过" : "驳回"}用户 ${target.username} 的实名认证`);

    return ok({ userId, status: approved ? "verified" : "rejected", reviewNote: note });
  } catch (err) {
    return errorResponse(err);
  }
}
