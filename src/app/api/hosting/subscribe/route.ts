import { errorResponse, ok, requireUser } from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";
import { listSubscriptions, subscribeHosting } from "@/lib/hosting";
import { hostingBudgetCheck } from "@/lib/invest";

export const dynamic = "force-dynamic";

/** 我的托管持仓 */
export async function GET() {
  try {
    const user = await requireUser();
    return ok({ subscriptions: await listSubscriptions(user.id) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** 认购托管份额：金额、额度、日预算都在服务端校验，前端只做展示 */
export async function POST(req: Request) {
  try {
    await ensureBootstrap();
    const user = await requireUser();
    const body = (await req.json().catch(() => ({}))) as { productId?: number; amount?: number; premiumBp?: number; idemKey?: string };
    const productId = Number(body.productId ?? 0);
    const amount = Math.floor(Number(body.amount ?? 0));
    if (!productId) return Response.json({ ok: false, message: "请选择托管项目" }, { status: 400 });
    if (!Number.isFinite(amount) || amount <= 0) return Response.json({ ok: false, message: "认购份额无效" }, { status: 400 });

    const budget = await hostingBudgetCheck(user.id, amount);
    if (!budget.enough) {
      return Response.json(
        {
          ok: false,
          code: "DAILY_LIMIT",
          message: `已达每日投资上限 ${budget.limit.toLocaleString("en-US")} 账户额度，今日剩余 ${budget.remaining.toLocaleString("en-US")}`,
        },
        { status: 400 },
      );
    }

    const result = await subscribeHosting({
      userId: user.id,
      productId,
      amount,
      premiumBp: Number.isFinite(Number(body.premiumBp)) ? Number(body.premiumBp) : 0,
      idemKey: typeof body.idemKey === "string" && body.idemKey.length <= 96 ? body.idemKey : undefined,
    });
    return ok({ ...result, budget });
  } catch (err) {
    return errorResponse(err);
  }
}
