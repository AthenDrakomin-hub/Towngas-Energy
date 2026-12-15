import { eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications, users } from "@/db/schema";
import { errorResponse, ok, requireUser } from "@/lib/auth";
import { logTerminal } from "@/lib/logs";
import { maskIdCard, normalizeKycStatus, validateKycInput } from "@/lib/kyc";

export const dynamic = "force-dynamic";

async function loadKyc(userId: number) {
  const [row] = await db
    .select({
      realName: users.realName,
      idCard: users.idCard,
      kycStatus: users.kycStatus,
      kycSubmittedAt: users.kycSubmittedAt,
      kycReviewedAt: users.kycReviewedAt,
      kycReviewNote: users.kycReviewNote,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const status = normalizeKycStatus({
    kycStatus: row?.kycStatus,
    realName: row?.realName,
    idCard: row?.idCard,
  });
  return {
    status,
    kycStatus: status,
    realName: row?.realName ?? "",
    idCardMasked: maskIdCard(row?.idCard),
    submittedAt: row?.kycSubmittedAt ?? null,
    reviewedAt: row?.kycReviewedAt ?? null,
    reviewNote: row?.kycReviewNote ?? "",
  };
}

/** 获取当前用户实名认证状态 */
export async function GET() {
  try {
    const user = await requireUser();
    return ok(await loadKyc(user.id));
  } catch (err) {
    return errorResponse(err);
  }
}

/** 提交/重新提交实名认证：进入待审核，由后台审核闭环 */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = (await req.json().catch(() => ({}))) as { realName?: string; idCard?: string };
    const current = await loadKyc(user.id);
    if (current.status === "verified") {
      return Response.json({ ok: false, message: "已完成实名认证，无需重复提交" }, { status: 400 });
    }
    if (current.status === "pending") {
      return Response.json({ ok: false, message: "实名认证审核中，请耐心等待后台审核" }, { status: 400 });
    }
    const validated = validateKycInput(String(body.realName ?? ""), String(body.idCard ?? ""));
    if (!validated.ok) {
      return Response.json({ ok: false, message: validated.message }, { status: 400 });
    }

    await db
      .update(users)
      .set({
        realName: validated.realName,
        idCard: validated.idCard,
        kycStatus: "pending",
        kycSubmittedAt: new Date(),
        kycReviewedAt: null,
        kycReviewNote: null,
      })
      .where(eq(users.id, user.id));

    await db.insert(notifications).values({
      userId: user.id,
      title: "实名认证资料已提交",
      content: "您的实名认证资料已提交，后台审核完成后会更新认证状态。",
      type: "info",
    });
    await logTerminal("info", "实名", `用户 ${user.username} 提交实名认证资料，待后台审核`);

    return ok(await loadKyc(user.id));
  } catch (err) {
    return errorResponse(err);
  }
}
