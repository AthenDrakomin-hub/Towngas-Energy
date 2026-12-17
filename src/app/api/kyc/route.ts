import { eq } from "drizzle-orm";
import { db } from "@/db";
import { kycDetails, notifications, users } from "@/db/schema";
import { errorResponse, ok, requireUser } from "@/lib/auth";
import { logTerminal } from "@/lib/logs";
import { ensureBootstrap } from "@/lib/bootstrap";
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
  const [extra] = await db
    .select({
      bankName: kycDetails.bankName,
      bankCard: kycDetails.bankCard,
      agreementSignedAt: kycDetails.agreementSignedAt,
    })
    .from(kycDetails)
    .where(eq(kycDetails.userId, userId))
    .limit(1);
  const status = normalizeKycStatus({
    kycStatus: row?.kycStatus,
    realName: row?.realName,
    idCard: row?.idCard,
  });
  const bankCard = extra?.bankCard ?? "";
  return {
    status,
    kycStatus: status,
    realName: row?.realName ?? "",
    idCardMasked: maskIdCard(row?.idCard),
    bankName: extra?.bankName ?? "",
    bankCardMasked: bankCard ? `**** **** **** ${bankCard.slice(-4)}` : "",
    agreementSignedAt: extra?.agreementSignedAt ?? null,
    submittedAt: row?.kycSubmittedAt ?? null,
    reviewedAt: row?.kycReviewedAt ?? null,
    reviewNote: row?.kycReviewNote ?? "",
  };
}

/** 获取当前用户实名认证状态 */
export async function GET() {
  try {
    await ensureBootstrap();
    const user = await requireUser();
    return ok(await loadKyc(user.id));
  } catch (err) {
    return errorResponse(err);
  }
}

/** 提交/重新提交实名认证：进入待审核，由后台审核闭环 */
export async function POST(req: Request) {
  try {
    await ensureBootstrap();
    const user = await requireUser();
    const body = (await req.json().catch(() => ({}))) as {
      realName?: string;
      idCard?: string;
      bankName?: string;
      bankCard?: string;
      agreementSigned?: boolean;
    };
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
    const bankName = String(body.bankName ?? "").trim();
    const bankCard = String(body.bankCard ?? "").replace(/\s+/g, "");
    if (!bankName || bankName.length > 30) {
      return Response.json({ ok: false, message: "请填写开户银行名称" }, { status: 400 });
    }
    if (!/^\d{12,19}$/.test(bankCard)) {
      return Response.json({ ok: false, message: "请填写正确的本人银行卡号" }, { status: 400 });
    }
    if (body.agreementSigned !== true) {
      return Response.json({ ok: false, message: "请签署《港华能源投资保密协议》电子签" }, { status: 400 });
    }

    const now = new Date();
    await db
      .update(users)
      .set({
        realName: validated.realName,
        idCard: validated.idCard,
        kycStatus: "pending",
        kycSubmittedAt: now,
        kycReviewedAt: null,
        kycReviewNote: null,
      })
      .where(eq(users.id, user.id));
    await db
      .insert(kycDetails)
      .values({
        userId: user.id,
        bankName,
        bankCard,
        agreementSignedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: kycDetails.userId,
        set: { bankName, bankCard, agreementSignedAt: now, updatedAt: now },
      });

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
